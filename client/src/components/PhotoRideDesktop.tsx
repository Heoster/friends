import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
gsap.registerPlugin(ScrollTrigger);
import type { Memory } from '../types';
import { playSfx } from '../lib/sfx';

type Props = { frames: Memory[] };

export default function PhotoRide({ frames }: Props) {
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const trigger = useRef<ScrollTrigger | null>(null);
  const lastIndex = useRef(-1);
  const [active, setActive] = useState(0);
  const [webgl, setWebgl] = useState(false);
  const current = frames[active] || frames[0];
  const setIndex = useCallback((value: number) => {
    const index = Math.max(0, Math.min(frames.length - 1, value));
    if (index === lastIndex.current) return;
    lastIndex.current = index;
    setActive(index);
  }, [frames.length]);

  useEffect(() => {
    const node = section.current; const canvasNode = canvas.current;
    if (!node || !canvasNode || !frames.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvasNode, alpha: true, antialias: true, powerPreference: 'low-power' });
    } catch { setWebgl(false); return; }
    setWebgl(true);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.4));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x18372f, 17, 55);
    const camera = new THREE.PerspectiveCamera(41, 1, .1, 90);
    const resize = () => {
      const rect = canvasNode.getBoundingClientRect(); if (!rect.width || !rect.height) return;
      renderer.setSize(rect.width, rect.height, false);
      camera.aspect = rect.width / rect.height;
      camera.position.z = window.innerWidth < 650 ? 7.7 : 8.4;
      camera.fov = window.innerWidth < 650 ? 43 : 39;
      camera.updateProjectionMatrix();
      ScrollTrigger.refresh();
    };
    const hemi = new THREE.HemisphereLight(0xe7ebd8, 0x102a24, 1.55); scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffdfa0, 1.25); key.position.set(-3, 5, 9); scene.add(key);
    const gallery = new THREE.Group(); scene.add(gallery);
    const width = () => window.innerWidth < 650 ? 2.22 : 3.35;
    const gap = () => window.innerWidth < 650 ? 3.15 : 4.7;
    const textureLoader = new THREE.TextureLoader();
    let disposed = false;
    frames.forEach((photo, index) => {
      const group = new THREE.Group();
      const frameW = width();
      const aspect = (photo.width || 1000) / Math.max(1, photo.height || 800);
      const displayW = Math.min(frameW, 2.45 * aspect);
      const displayH = displayW / Math.max(.25, aspect);
      const backing = new THREE.Mesh(
        new THREE.BoxGeometry(frameW + .2, 3.05, .13),
        new THREE.MeshStandardMaterial({ color: 0xe8e0cb, roughness: .78 }),
      );
      group.add(backing);
      const placeholder = new THREE.Mesh(new THREE.PlaneGeometry(displayW, displayH), new THREE.MeshBasicMaterial({ color: 0x486253 }));
      placeholder.position.z = .08; group.add(placeholder);
      const label = new THREE.Mesh(new THREE.PlaneGeometry(.72, .055), new THREE.MeshBasicMaterial({ color: index % 2 ? 0xd85c3f : 0xe5b955 }));
      label.position.set(0, -1.41, .11); group.add(label);
      group.position.set(index * gap(), Math.sin(index * .8) * .22, -1.2 - (index % 3) * .15);
      group.rotation.y = index % 2 ? -.045 : .045;
      gallery.add(group);

      const addTexture = (texture: THREE.Texture) => {
        if (disposed) { texture.dispose(); return; }
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.generateMipmaps = true;
        const imagePlane = new THREE.Mesh(new THREE.PlaneGeometry(displayW, displayH), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
        imagePlane.position.z = .09; group.add(imagePlane); group.remove(placeholder);
        placeholder.geometry.dispose(); placeholder.material.dispose();
      };
      const scale = Math.min(1, 900 / Math.max(photo.width || 900, photo.height || 900));
      if ('createImageBitmap' in window) {
        fetch(photo.image).then(r => { if (!r.ok) throw new Error('image missing'); return r.blob(); })
          // ImageBitmap ignores THREE.Texture.flipY; orient it at decode time so the ride isn't upside down.
          .then(blob => createImageBitmap(blob, { imageOrientation: 'flipY', resizeWidth: Math.max(1, Math.round((photo.width || 900) * scale)), resizeHeight: Math.max(1, Math.round((photo.height || 900) * scale)), resizeQuality: 'high' }))
          .then(bitmap => { const texture = new THREE.Texture(bitmap); texture.needsUpdate = true; addTexture(texture); })
          .catch(() => textureLoader.load(photo.image, addTexture));
      } else textureLoader.load(photo.image, addTexture);
    });

    const lines = new THREE.Group();
    const lineMaterial = new THREE.LineBasicMaterial({ color: 0x9fbc91, transparent: true, opacity: .12 });
    for (let y = -2.9; y <= 3; y += 1.45) {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-8, y, -3), new THREE.Vector3(frames.length * gap() + 8, y, -3)]);
      lines.add(new THREE.Line(geo, lineMaterial));
    }
    scene.add(lines);
    const points = new Float32Array(180 * 3);
    for (let i = 0; i < 180; i++) { points[i * 3] = Math.random() * frames.length * gap(); points[i * 3 + 1] = (Math.random() - .5) * 7; points[i * 3 + 2] = (Math.random() - .5) * 4; }
    const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(points, 3));
    const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xe5c982, size: .024, transparent: true, opacity: .42 })); scene.add(dust);

    let targetProgress = 0; let activeOnScreen = false;
    const maxX = Math.max(0, (frames.length - 1) * gap());
    const ticker = () => {
      if (!activeOnScreen) return;
      // ScrollTrigger already smooths progress; don't add a second frame-rate-dependent camera lerp.
      const x = targetProgress * maxX;
      camera.position.x = x; camera.lookAt(x + .12, 0, -1.25);
      renderer.render(scene, camera);
    }; 
    gsap.ticker.add(ticker);
    trigger.current = ScrollTrigger.create({
      id: 'saare-yaar-photo-ride', trigger: node, start: 'top top', end: 'bottom bottom', scrub: .5,
      onUpdate(self) {
        targetProgress = self.progress;
        setIndex(Math.round(self.progress * Math.max(0, frames.length - 1)));
      },
    });
    const observer = new IntersectionObserver(entries => { activeOnScreen = entries.some(entry => entry.isIntersecting); }, { threshold: 0 });
    observer.observe(node);
    const onResize = () => { resize(); gallery.children.forEach((group, index) => { group.position.x = index * gap(); }); };
    resize(); window.addEventListener('resize', onResize, { passive: true });
    const onNavigate = (event: Event) => {
      const index = Number((event as CustomEvent<number>).detail);
      if (!trigger.current) return;
      const amount = index / Math.max(1, frames.length - 1);
      const target = trigger.current.start + amount * (trigger.current.end - trigger.current.start);
      if (window.__saareLenis) window.__saareLenis.scrollTo(target, { duration: .65 });
      else window.scrollTo({ top: target, behavior: 'smooth' });
    };
    window.addEventListener('saare:go-frame', onNavigate);

    return () => {
      disposed = true;
      gsap.ticker.remove(ticker);
      observer.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('saare:go-frame', onNavigate);
      trigger.current?.kill(); trigger.current = null;
      scene.traverse(object => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Points || object instanceof THREE.Line) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach(material => { if ('map' in material && material.map) material.map.dispose(); material.dispose(); });
        }
      });
      renderer.dispose();
    };
  }, [frames, setIndex]);

  const go = (direction: number) => {
    playSfx('flip');
    window.dispatchEvent(new CustomEvent('saare:go-frame', { detail: Math.max(0, Math.min(frames.length - 1, active + direction)) }));
  };

  if (!frames.length) return <div className="ride-loading">Album ke frames aa rahe hain…</div>;
  return (
    <section className="ride-section" id="ride" ref={section} aria-label="Side-scrolling 3D photo ride">
      <div className="ride-stage">
        <canvas ref={canvas} className="memory-scene" aria-label="Teen-dimensional side-scrolling yaadon ki gallery" />
        {!webgl && <img className="ride-fallback" src={current?.image} alt={current?.alt || 'School friends ki photo'} />}
        <div className="ride-vignette" aria-hidden="true" />
        <div className="ride-topline"><span data-scramble>02 / PHOTO RIDE</span><span>SCROLL KARO · FRAMES SIDE MEIN CHALENGE</span></div>
        <div key={current?.id} className="ride-caption" aria-live="polite">
          <span className="ride-counter">FRAME {String(active + 1).padStart(2, '0')} / {String(frames.length).padStart(2, '0')}</span>
          <p className="ride-source">{current?.collection || 'SARE YAAR ARCHIVE'}</p>
          <h2 data-scramble>{current?.title || 'Ek minute, yeh waali dekho.'}</h2>
          <p>{current?.caption || 'Har photo ke peeche apna ek scene hai, yaar.'}</p>
        </div>
        <div className="ride-controls"><button type="button" onClick={() => go(-1)} disabled={active === 0} aria-label="Pichhla frame">←</button><div className="ride-progress"><span style={{ width: `${frames.length < 2 ? 100 : active / (frames.length - 1) * 100}%` }} /></div><button type="button" onClick={() => go(1)} disabled={active === frames.length - 1} aria-label="Agla frame">→</button></div>
        <div className="ride-hint"><span className="gesture-icon">↔</span><span>Scroll karo ya buttons dabao<br /><small>Mobile pe neeche swipe karna</small></span></div>
        <span className="ride-edge-note">SCHOOL KE BAAD BHI SCENE CHALTA RAHA</span>
      </div>
    </section>
  );
}
