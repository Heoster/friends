import {
  useCallback, useEffect, useLayoutEffect, useRef, useState,
} from 'react';
import { useGesture } from '@use-gesture/react';
import { Drawer } from 'vaul';
import gsap from 'gsap';
import Flip from 'gsap/Flip';
import * as THREE from 'three';
import { memoryVertexShader, memoryFragmentShader } from '../lib/memoryShader';
import { lockPageScroll, unlockPageScroll } from '../lib/scrollLock';
import { playSfx } from '../lib/sfx';
import type { Memory } from '../types';
import type { ScrollState } from '../lib/usePageSmoothScroll';

gsap.registerPlugin(Flip);

type Props = {
  photos: Memory[];
  index: number;
  onChange: (next: number) => void;
  onClose: () => void;
  scrollState: { current: ScrollState };
};

type StageState = { dragX: number; dragY: number; scale: number; originX: number; originY: number };

type TextureEntry = {
  texture: THREE.Texture;
  ready: boolean;
  waiters: Array<(texture: THREE.Texture) => void>;
};

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/**
 * Full-screen memory viewer.
 *
 * - Shared-element open: GSAP Flip morphs the card image into the viewer;
 *   close uses Flip.fit back to the card.
 * - Gestures (@use-gesture/react): horizontal drag cross-fades between
 *   memories through the shader, downward flick closes, two-finger pinch
 *   zooms (pan when zoomed), pinch-in below 0.8 dismisses.
 * - WebGL: one fullscreen quad, GLSL cover-fit + velocity warp + RGB split,
 *   rendered inside gsap.ticker (the page's single RAF). DPR clamped to 1.5,
 *   every GPU resource disposed on unmount, 2D <img> fallback if the context
 *   is lost or WebGL is unavailable.
 * - vaul bottom sheet holds the memory story without obscuring the photo.
 * - Scroll velocity arrives through the shared scrollState ref (zero renders).
 */
export default function MemoryViewer({ photos, index, onChange, onClose, scrollState }: Props) {
  const photo = photos[index];
  const overlayRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [canvasReady, setCanvasReady] = useState(false);
  const reduced = useRef(window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // Mutable interaction state — read/written directly, never rendered.
  const stageState = useRef<StageState>({ dragX: 0, dragY: 0, scale: 1, originX: 50, originY: 50 });
  const swipe = useRef<{ axis: 'x' | 'y' | null; dir: number }>({ axis: null, dir: 1 });
  const pinchActive = useRef(false);
  const pinchBaseRef = useRef(1);
  const pinchVisualBaseRef = useRef(1);
  const flickVelocity = useRef(0);
  const previewRef = useRef<{ target: number; progress: number } | null>(null);
  const texBForRef = useRef(-1);
  const closingRef = useRef(false);
  const indexRef = useRef(index);
  const photosRef = useRef(photos);
  const onChangeRef = useRef(onChange);
  indexRef.current = index;
  photosRef.current = photos;
  onChangeRef.current = onChange;

  const uniformsRef = useRef<Record<string, THREE.IUniform> | null>(null);
  const assignARef = useRef<((mem: Memory) => void) | null>(null);
  const assignBRef = useRef<((mem: Memory, forIndex: number) => void) | null>(null);

  const applyStageTransform = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const { dragX, dragY, scale, originX, originY } = stageState.current;
    stage.style.transformOrigin = `${originX}% ${originY}%`;
    stage.style.transform = `translate3d(${dragX}px, ${dragY}px, 0) scale(${scale})`;
  }, []);

  const springStage = useCallback(() => {
    const state = stageState.current;
    state.originX = 50;
    state.originY = 50;
    if (reduced.current) {
      state.dragX = 0; state.dragY = 0; state.scale = 1;
      applyStageTransform();
      return;
    }
    gsap.to(state, {
      dragX: 0, dragY: 0, scale: 1,
      duration: .38, ease: 'power2.out', onUpdate: applyStageTransform,
    });
  }, [applyStageTransform]);

  const applyPreview = useCallback(() => {
    const uniforms = uniformsRef.current;
    const preview = previewRef.current;
    if (!uniforms || !preview) return;
    uniforms.uDir.value = preview.target > indexRef.current ? 1 : -1;
    if (texBForRef.current === preview.target) {
      uniforms.uProgress.value = preview.progress;
    } else {
      // Neighbour texture not decoded yet — hold at 0 and assign when ready.
      uniforms.uProgress.value = 0;
      const mem = photosRef.current[preview.target];
      if (mem) assignBRef.current?.(mem, preview.target);
    }
  }, []);

  /* ——— Close: fade the chrome/scrim, Flip.fit the image back to its card ——— */
  const close = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setSheetOpen(false);
    playSfx('flip');
    const overlay = overlayRef.current;
    const viewerImg = imgRef.current;
    const canvas = canvasRef.current;
    const current = photosRef.current[indexRef.current];
    const card = current
      ? document.querySelector<HTMLElement>(`[data-mv-img="${CSS.escape(current.id)}"]`)
      : null;
    const duration = (value: number) => (reduced.current ? 0 : value);

    const chrome = overlay?.querySelectorAll<HTMLElement>('.mv-counter, .mv-close, .mv-title, .mv-story-btn');
    if (chrome?.length) gsap.to(chrome, { opacity: 0, duration: duration(.2), ease: 'power1.out' });
    if (canvas) gsap.to(canvas, { opacity: 0, duration: duration(.15) });

    const finish = () => onClose();

    if (reduced.current || !viewerImg || !card) {
      if (overlay) gsap.to(overlay, { opacity: 0, duration: duration(.25), onComplete: finish });
      else finish();
      return;
    }
    if (overlay) gsap.to(overlay, { opacity: 0, duration: duration(.4), ease: 'power2.inOut' });
    viewerImg.style.willChange = 'transform';
    Flip.fit(viewerImg, card, {
      duration: duration(.5),
      ease: 'power3.inOut',
      absolute: true,
      onComplete: () => {
        viewerImg.style.willChange = 'auto';
        finish();
      },
    });
  }, [onClose]);

  /* ——— Mount: scroll lock, shared-element open, focus + Escape ——— */
  useLayoutEffect(() => {
    lockPageScroll();
    const overlay = overlayRef.current;
    const viewerImg = imgRef.current;
    const card = document.querySelector<HTMLElement>(`[data-mv-img="${CSS.escape(photo.id)}"]`);
    if (reduced.current) {
      if (overlay) gsap.set(overlay, { opacity: 1 });
      return () => unlockPageScroll();
    }
    if (overlay) gsap.set(overlay, { opacity: 0 });
    const chrome = overlay?.querySelectorAll<HTMLElement>('.mv-counter, .mv-close, .mv-title, .mv-story-btn');
    if (chrome?.length) gsap.set(chrome, { opacity: 0, y: 10 });
    if (viewerImg && card) {
      const state = Flip.getState(card);
      viewerImg.style.willChange = 'transform';
      Flip.from(state, {
        targets: viewerImg,
        duration: .55,
        ease: 'power3.inOut',
        absolute: true,
        onComplete: () => { viewerImg.style.willChange = 'auto'; },
      });
    }
    if (overlay) gsap.to(overlay, { opacity: 1, duration: .3, ease: 'power1.out' });
    if (chrome?.length) gsap.to(chrome, { opacity: 1, y: 0, duration: .4, delay: .22, stagger: .05, ease: 'power2.out' });
    return () => unlockPageScroll();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- open morph runs once per viewer mount
  }, []);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Tab' && !sheetOpen) {
        // Keep focus inside the dialog while the sheet is closed (vaul's own
        // trap takes over while it is open).
        const overlay = overlayRef.current;
        if (!overlay) return;
        const focusable = Array.from(overlay.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]'));
        if (!focusable.length) { event.preventDefault(); return; }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement;
        if (!overlay.contains(active)) { event.preventDefault(); first.focus(); }
        else if (event.shiftKey && active === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && active === last) { event.preventDefault(); first.focus(); }
        return;
      }
      if (event.key !== 'Escape') return;
      if (sheetOpen) { setSheetOpen(false); return; }
      event.preventDefault();
      close();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      previousFocus?.focus({ preventScroll: true });
    };
  }, [sheetOpen, close]);

  /* ——— WebGL stage: renderer, shader quad, textures, single-ticker render ——— */
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'high-performance' });
      if (!renderer.getContext()) throw new Error('no context');
    } catch {
      setCanvasReady(false);
      return; // 2D DOM <img> fallback stays visible
    }

    let disposed = false;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5)); // mobile GPU hygiene
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const geometry = new THREE.PlaneGeometry(2, 2);
    const uniforms: Record<string, THREE.IUniform> = {
      uTexA: { value: new THREE.Texture() },
      uTexB: { value: new THREE.Texture() },
      uRes: { value: new THREE.Vector2(1, 1) },
      uImgA: { value: new THREE.Vector2(1, 1) },
      uImgB: { value: new THREE.Vector2(1, 1) },
      uProgress: { value: 0 },
      uVelocity: { value: 0 },
      uTime: { value: 0 },
      uDir: { value: 1 },
    };
    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: memoryVertexShader,
      fragmentShader: memoryFragmentShader,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    scene.add(new THREE.Mesh(geometry, material));
    uniformsRef.current = uniforms;

    const setSize = () => {
      const rect = stage.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      renderer.setSize(width, height, false);
      (uniforms.uRes.value as THREE.Vector2).set(width, height);
    };
    setSize();
    const resizeObserver = new ResizeObserver(setSize);
    resizeObserver.observe(stage);

    // Texture cache: loads once, waiters flush on decode, all disposed on unmount.
    const textureLoader = new THREE.TextureLoader();
    const textures = new Map<string, TextureEntry>();
    const withTexture = (mem: Memory, cb: (texture: THREE.Texture) => void) => {
      if (disposed) return;
      let entry = textures.get(mem.id);
      if (!entry) {
        const texture = textureLoader.load(
          mem.image,
          loaded => {
            if (disposed) { texture.dispose(); return; }
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.minFilter = THREE.LinearFilter;
            texture.magFilter = THREE.LinearFilter;
            texture.needsUpdate = true;
            const ready = textures.get(mem.id);
            if (!ready) return;
            ready.ready = true;
            ready.waiters.splice(0).forEach(waiter => waiter(ready.texture));
            void loaded;
          },
          undefined,
          () => { textures.delete(mem.id); },
        );
        entry = { texture, ready: false, waiters: [] };
        textures.set(mem.id, entry);
      }
      if (entry.ready) cb(entry.texture);
      else entry.waiters.push(cb);
    };

    const setImageUniform = (uniform: THREE.IUniform, texture: THREE.Texture) => {
      uniform.value = texture;
      const image = texture.image as HTMLImageElement | undefined;
      const target = uniform === uniforms.uTexA ? uniforms.uImgA : uniforms.uImgB;
      (target.value as THREE.Vector2).set(
        image?.naturalWidth || image?.width || 1,
        image?.naturalHeight || image?.height || 1,
      );
    };

    assignARef.current = mem => {
      withTexture(mem, texture => {
        if (disposed || photosRef.current[indexRef.current]?.id !== mem.id) return;
        setImageUniform(uniforms.uTexA, texture);
        setCanvasReady(true);
      });
    };
    assignBRef.current = (mem, forIndex) => {
      withTexture(mem, texture => {
        if (disposed) return;
        if (indexRef.current + swipe.current.dir !== forIndex) return;
        setImageUniform(uniforms.uTexB, texture);
        texBForRef.current = forIndex;
        const preview = previewRef.current;
        if (preview && preview.target === forIndex) uniforms.uProgress.value = preview.progress;
      });
    };

    const onContextLost = (event: Event) => {
      event.preventDefault();
      setCanvasReady(false);
      uniformsRef.current = null;
      assignARef.current = null;
      assignBRef.current = null;
    };
    canvas.addEventListener('webglcontextlost', onContextLost);

    // Single unified RAF: this render rides the same gsap.ticker as Lenis.
    const render = (time: number) => {
      const scroll = scrollState.current;
      const targetVelocity = clamp(scroll.velocity * .3 + flickVelocity.current * .5, -1, 1);
      const velocity = uniforms.uVelocity.value as number;
      uniforms.uVelocity.value = velocity + (targetVelocity - velocity) * .1;
      flickVelocity.current *= .93;
      uniforms.uTime.value = time;
      renderer.render(scene, camera);
    };
    gsap.ticker.add(render);

    return () => {
      disposed = true;
      gsap.ticker.remove(render);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      resizeObserver.disconnect();
      uniformsRef.current = null;
      assignARef.current = null;
      assignBRef.current = null;
      textures.forEach(entry => entry.texture.dispose());
      textures.clear();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    };
  }, [scrollState]);

  /* ——— Committed index: reset crossfade, warm both neighbours ——— */
  useEffect(() => {
    const current = photos[index];
    if (!current) return;
    previewRef.current = null;
    texBForRef.current = -1;
    const uniforms = uniformsRef.current;
    if (uniforms) uniforms.uProgress.value = 0;
    assignARef.current?.(current);
    const previous = photos[index - 1];
    const next = photos[index + 1];
    if (previous) assignBRef.current?.(previous, index - 1);
    if (next) assignBRef.current?.(next, index + 1);
    if (uniforms) uniforms.uDir.value = 1;
  }, [index, photos]);

  /* ——— Sheet open: lift and shrink the stage so the photo stays visible ——— */
  useEffect(() => {
    const state = stageState.current;
    state.originX = 50;
    state.originY = 50;
    const targetY = sheetOpen ? -Math.round(window.innerHeight * .1) : 0;
    const targetScale = sheetOpen ? .94 : 1;
    if (reduced.current) {
      state.dragY = targetY;
      state.scale = targetScale;
      applyStageTransform();
      return;
    }
    gsap.to(state, {
      dragY: targetY, scale: targetScale,
      duration: .4, ease: 'power2.out', onUpdate: applyStageTransform,
    });
  }, [sheetOpen, applyStageTransform]);

  /* ——— Gestures: swipe cross-fade, flick-to-close, pinch zoom + pan ——— */
  useGesture(
    {
      onDrag: state => {
        if (pinchActive.current || closingRef.current) return;
        const stage = stageRef.current;
        if (!stage) return;
        const stageNow = stageState.current;
        const [mx, my] = state.movement;

        if (state.first) {
          swipe.current.axis = null;
          flickVelocity.current = 0;
          if (uniformsRef.current) gsap.killTweensOf(uniformsRef.current.uProgress);
          gsap.killTweensOf(stageNow);
        }
        if (state.axis) swipe.current.axis = state.axis;
        const axis = swipe.current.axis;

        if (stageNow.scale > 1.03) {
          // Zoomed: pan only (compositor writes).
          if (state.first) {
            (stageNow as StageState & { panBaseX?: number; panBaseY?: number }).panBaseX = stageNow.dragX;
            (stageNow as StageState & { panBaseX?: number; panBaseY?: number }).panBaseY = stageNow.dragY;
          }
          const base = stageNow as StageState & { panBaseX?: number; panBaseY?: number };
          const rect = stage.getBoundingClientRect();
          const limitX = rect.width * (stageNow.scale - 1) * .5;
          const limitY = rect.height * (stageNow.scale - 1) * .5;
          stageNow.dragX = clamp((base.panBaseX ?? 0) + mx, -limitX, limitX);
          stageNow.dragY = clamp((base.panBaseY ?? 0) + my, -limitY, limitY);
          applyStageTransform();
        } else if (axis === 'x') {
          const width = stage.clientWidth || 1;
          const dir = mx < 0 ? 1 : -1;
          const target = indexRef.current + dir;
          const inRange = target >= 0 && target < photosRef.current.length;
          swipe.current.dir = dir;
          const progress = Math.min(Math.abs(mx) / width, 1) * (inRange ? 1 : .22);
          previewRef.current = { target, progress };
          const uniforms = uniformsRef.current;
          if (uniforms) {
            applyPreview();
          } else {
            // 2D fallback: peek the image toward the drag.
            stageNow.dragX = mx * .3;
            applyStageTransform();
          }
          const sign = Math.sign(mx) || state.direction[0];
          flickVelocity.current = sign * Math.min(Math.abs(state.velocity[0]), 2.5);
        } else if (axis === 'y') {
          const down = Math.max(my, 0);
          stageNow.dragY = down * .85;
          stageNow.scale = 1 - Math.min(down / 1400, .16);
          applyStageTransform();
          flickVelocity.current = Math.sign(my) * Math.min(Math.abs(state.velocity[1]), 2.5);
        }

        if (state.last) {
          if (axis === 'x') {
            const preview = previewRef.current;
            const uniforms = uniformsRef.current;
            const target = preview?.target ?? -1;
            const inRange = target >= 0 && target < photosRef.current.length;
            const fastFlick = Math.abs(state.velocity[0]) > .45;
            const shouldCommit = inRange && ((preview?.progress ?? 0) > .28 || fastFlick);
            previewRef.current = null;
            stageNow.dragX = 0;
            if (shouldCommit && uniforms && texBForRef.current === target) {
              // Progress is reset by the committed-index effect AFTER the new
              // photo becomes texture A — resetting here would flash frame of
              // the old photo.
              gsap.to(uniforms.uProgress, {
                value: 1, duration: reduced.current ? 0 : .4, ease: 'power2.out',
                onComplete: () => { onChangeRef.current(target); },
              });
            } else if (shouldCommit) {
              // Neighbour not decoded yet: commit instantly via the DOM layer.
              const img = imgRef.current;
              if (img && !reduced.current) {
                gsap.to(img, {
                  opacity: 0, duration: .15,
                  onComplete: () => { onChangeRef.current(target); gsap.to(img, { opacity: 1, duration: .25 }); },
                });
              } else onChangeRef.current(target);
            } else {
              if (uniforms) gsap.to(uniforms.uProgress, { value: 0, duration: reduced.current ? 0 : .25, ease: 'power2.out' });
              springStage();
            }
            if (!uniforms) applyStageTransform();
          } else if (axis === 'y') {
            const flickDown = my > stage.clientHeight * .2 || state.velocity[1] > .6;
            if (flickDown && my > 40) close();
            else springStage();
          } else {
            springStage();
          }
        }
      },
      onPinch: state => {
        if (closingRef.current) return;
        const stage = stageRef.current;
        if (!stage) return;
        const stageNow = stageState.current;
        if (state.first) {
          pinchActive.current = true;
          gsap.killTweensOf(stageNow);
          // Zoom is relative to whatever scale the stage had when this pinch
          // started — immune to how the library accumulates pinch offset.
          pinchBaseRef.current = Math.max(state.offset[0], .0001);
          pinchVisualBaseRef.current = stageNow.scale;
        }
        const relative = state.offset[0] / pinchBaseRef.current;
        const scale = clamp(pinchVisualBaseRef.current * relative, .6, 3);
        const rect = stage.getBoundingClientRect();
        stageNow.scale = scale;
        stageNow.originX = clamp((state.origin[0] - rect.left) / Math.max(rect.width, 1) * 100, 0, 100);
        stageNow.originY = clamp((state.origin[1] - rect.top) / Math.max(rect.height, 1) * 100, 0, 100);
        applyStageTransform();
        if (state.last) {
          pinchActive.current = false;
          if (scale < .82) close();
          else if (scale < 1.02) springStage();
        }
      },
    },
    {
      target: stageRef,
      eventOptions: { passive: false },
      drag: { filterTaps: true },
    },
  );

  if (!photo) return null;

  return (
    <div className="mv-overlay" ref={overlayRef} role="dialog" aria-modal="true" aria-label={`${photo.title} — memory`}>
      <div className="mv-scrim" onClick={close} aria-hidden="true" />
      <div className="mv-stage" ref={stageRef}>
        <img
          ref={imgRef}
          className="mv-img"
          src={photo.image}
          alt={photo.alt}
          width={photo.width}
          height={photo.height}
          draggable={false}
        />
        <canvas ref={canvasRef} className={`mv-canvas${canvasReady ? ' ready' : ''}`} aria-hidden="true" />
      </div>
      <div className="mv-chrome">
        <span className="mv-counter">{String(index + 1).padStart(2, '0')} / {String(photos.length).padStart(2, '0')}</span>
        <button ref={closeRef} type="button" className="mv-close" onClick={close} aria-label="Memory band karo">✕</button>
        <div className="mv-title"><h2>{photo.title}</h2><p>{photo.collection}</p></div>
        <Drawer.Root open={sheetOpen} onOpenChange={setSheetOpen} shouldScaleBackground={false} disablePreventScroll>
          <button type="button" className="mv-story-btn" onClick={() => { playSfx('tap'); setSheetOpen(true); }} aria-expanded={sheetOpen}>
            Kahani padho <span aria-hidden="true">↑</span>
          </button>
          <Drawer.Portal>
            <Drawer.Overlay className="mv-sheet-overlay" />
            <Drawer.Content className="mv-sheet" data-lenis-prevent>
              <Drawer.Handle />
              <Drawer.Title className="mv-sheet-title">{photo.title}</Drawer.Title>
              <p className="mv-sheet-caption">{photo.caption}</p>
              <div className="mv-sheet-meta">
                <span>{photo.collection}</span>
                {photo.sourceUrl
                  ? <a href={photo.sourceUrl} target="_blank" rel="noreferrer">{photo.sourceLabel || 'Source'} ↗</a>
                  : <span>{photo.sourceLabel}</span>}
              </div>
              {photo.tags.length > 0 && (
                <ul className="mv-sheet-tags">{photo.tags.map(tag => <li key={tag}>{tag}</li>)}</ul>
              )}
              <button type="button" className="mv-sheet-close" onClick={() => setSheetOpen(false)}>Band karo</button>
            </Drawer.Content>
          </Drawer.Portal>
        </Drawer.Root>
      </div>
    </div>
  );
}
