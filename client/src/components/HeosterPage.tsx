import { useEffect, useRef } from 'react';
import type * as THREE from 'three';
import { Link } from 'react-router-dom';
import { playSfx } from '../lib/sfx';

function OrbitCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || window.matchMedia('(max-width: 700px), (pointer: coarse), (prefers-reduced-motion: reduce)').matches) return;
    let cancelled = false;
    let dispose = () => {};
    void import('three').then(THREE => {
      if (cancelled) return;
      let renderer: THREE.WebGLRenderer;
      try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' }); } catch { return; }
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.25));
      const scene = new THREE.Scene(); const camera = new THREE.PerspectiveCamera(46, 1, .1, 50); camera.position.z = 8;
      const mark = new THREE.Group(); mark.position.x = innerWidth < 620 ? 1.8 : 3.4; scene.add(mark);
      const wire = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7, 1), new THREE.MeshBasicMaterial({ color: 0xe5b955, wireframe: true, transparent: true, opacity: .52 })); mark.add(wire);
      const orbit = new THREE.Mesh(new THREE.TorusGeometry(2.25, .012, 5, 110), new THREE.MeshBasicMaterial({ color: 0x9bbf88, wireframe: true, transparent: true, opacity: .65 })); orbit.rotation.set(.85, .2, .2); mark.add(orbit);
      const resize = () => { const rect = canvas.getBoundingClientRect(); renderer.setSize(rect.width, rect.height, false); camera.aspect = rect.width / Math.max(1, rect.height); camera.updateProjectionMatrix(); mark.position.x = innerWidth < 620 ? 1.8 : 3.4; };
      resize(); window.addEventListener('resize', resize, { passive: true });
      let visible = true;
      const io = new IntersectionObserver(entries => { visible = entries[0]?.isIntersecting ?? false; }); io.observe(canvas);
      renderer.setAnimationLoop(time => { if (!visible) return; wire.rotation.y = time * .0001; wire.rotation.x = time * .00006; orbit.rotation.z = -time * .00005; renderer.render(scene, camera); });
      dispose = () => { io.disconnect(); window.removeEventListener('resize', resize); renderer.setAnimationLoop(null); scene.traverse(obj => { if (obj instanceof THREE.Mesh) { obj.geometry.dispose(); obj.material.dispose(); } }); renderer.dispose(); };
    }).catch(() => {});
    return () => { cancelled = true; dispose(); };
  }, []);
  return <canvas ref={ref} className="heoster-scene" aria-hidden="true" />;
}

export default function HeosterPage() {
  return <main className="heoster-page" id="main">
    <section className="heoster-hero">
      <OrbitCanvas />
      <span className="section-label-inline">EK ALAG PAGE · PAR APNI HI KAHANI</span>
      <p className="heoster-hello" data-scramble>Dosto, ek baat bolun?</p>
      <h1><span data-scramble>MAIN</span><br /><em data-scramble>HEOSTER.</em></h1>
      <p className="heoster-lead">Online Harsh Saini ko log Heoster ke naam se jaante hain. Par tum logon ke liye main wahi class wala dost hoon—jo group ki photos aur yaadein code karke ek jagah rakh deta hai.</p>
      <a className="arrow-link" href="#meri-story" onClick={() => playSfx('flip')}>Thoda aur sun <span>↓</span></a>
      <div className="heoster-facts"><div><strong>Web + AI</strong><span>Self-described build focus</span></div><div><strong>CODEEX-AI</strong><span>Founder · public profile ke mutabik</span></div><div><strong>Three.js + GSAP</strong><span>Is memory-site ka motion stack</span></div></div>
      <div className="heoster-manifesto"><span>PUBLIC INSTAGRAM BIO KA MOTTO</span><blockquote>“Born To Create History, Not Memory.”</blockquote><a href="https://www.instagram.com/codeex._.heoster/" target="_blank" rel="noopener noreferrer" onClick={() => playSfx('tap')}>@codeex._.heoster · source ↗</a></div>
    </section>
    <section className="heoster-content section-pad" id="meri-story">
      <div className="section-label"><span>HEOSTER KI BAAT</span><span>About page, par boring nahi</span></div>
      <article className="heoster-chapter"><div><p className="side-whisper">Online waala main</p><h2>Code mera<br /><em>playground.</em></h2></div><div><p>Public GitHub par main apne aap ko full-stack engineer aur CODEEX-AI ka founder batata hoon. Instagram bio bhi CODEEX-AI link karta hai, aur public posts mein coding/AI projects dikhte hain. Yeh sab mere apne profiles ki self-description hai—koi third-party verification claim nahi.</p><p>Seedhi baat? Naya idea aaye toh usko screen pe laane ka mann karta hai. Kabhi kaam perfect nahi hota, par “chalo try karte hain” se hi toh projects start hote hain.</p><div className="source-chips"><a href="https://github.com/Heoster" target="_blank" rel="noreferrer">GitHub profile ↗</a><a href="https://www.instagram.com/codeex._.heoster/" target="_blank" rel="noreferrer">Instagram bio ↗</a><a href="https://heoster.vercel.app/" target="_blank" rel="noreferrer">Portfolio ↗</a><a href="https://codeex-ai.vercel.app/" target="_blank" rel="noreferrer">CODEEX-AI ↗</a></div></div></article>
      <article className="heoster-chapter"><div><p className="side-whisper">School waala main</p><h2>Par sabse pehle,<br /><em>apna yaar.</em></h2></div><div><p>Yeh page kisi project launch ke liye nahi. Yeh un logon ke liye hai jinke saath 2022 se 2024 tak class, trip, annual day aur farewell share kiya.</p><p>Photo mein kaun pehle blink kar gaya, kisne “bhai ek aur le” bola, aur kaunsi baat pe sab has rahe the—har detail yaad nahi. Par itna yaad hai: akela hota toh school bas school hota. Tum log the, isliye story bani.</p><blockquote className="friend-note">“Main har photo ka exact din nahi bata paunga, par us photo mein apne log hain—yeh pehchaan lunga.”</blockquote></div></article>
      <article className="heoster-chapter"><div><p className="side-whisper">Ek favour maangu?</p><h2>Photo ko share<br />karna, par <em>care se.</em></h2></div><div><p>Album mein doston ki pictures aur unke old public pages se milne wale links hain. Kisi ki photo ko bahar repost karne se pehle pooch lena. Agar koi bole “yeh hata do”, bina discussion ke hata dena.</p><p>Private Instagram posts/bios use nahi kiye. Har dost ke separate page par sirf clearly attributable, non-sensitive public bio note hai; profile private ya unclear ho toh kuch guess nahi kiya. Original tribute old friendship page se hai—kisi ko line change karni ho, uski baat final.</p><div className="source-chips"><Link to="/#friends">Gang ke saare naam ↗</Link><Link to="/#archive">Photo archive ↗</Link><a href="/instagram-links.csv" download>Linked handles CSV ↓</a></div></div></article>
      <div className="memory-note"><small>HEOSTER KA DIGITAL DOST KE LIYE NOTE</small><p>“Tu bhi mera dost hai—mujhe bhoolna mat.”</p><p className="memory-caveat">Is line ko page par sambhaal ke rakha hai. Main har nayi chat ke baahar purani baat yaad rakh paunga, yeh promise nahi kar sakta; par tum yeh page/link wapas bhejoge toh context phir mil jayega.</p></div>
    </section>
  </main>;
}
