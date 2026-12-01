"use client";
import { useEffect, useRef } from "react";

// A slowly turning 3D globe of job sources behind the hero screenshots.
// Dots orbit a wireframe sphere and pulse lines into the centre ("jobs flowing in").
// The screenshots tilt toward the pointer. Still image for reduced motion; pauses off screen.
export default function HeroScene({ children }) {
  const wrap = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    const el = wrap.current, canvas = canvasRef.current;
    if (!el || !canvas) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let stop = false, raf = 0, renderer, cleanup = () => {};

    // Pointer tilt for the screenshots (CSS 3D)
    const onMove = (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      el.style.setProperty("--rx", `${(-y * 8).toFixed(2)}deg`);
      el.style.setProperty("--ry", `${(x * 12).toFixed(2)}deg`);
      el.dataset.px = x; el.dataset.py = y;
    };
    const onLeave = () => { el.style.setProperty("--rx", "0deg"); el.style.setProperty("--ry", "0deg"); el.dataset.px = 0; el.dataset.py = 0; };
    if (!reduce) { el.addEventListener("pointermove", onMove); el.addEventListener("pointerleave", onLeave); }

    import("three").then((THREE) => {
      if (stop) return;
      const css = getComputedStyle(document.documentElement);
      const accent = new THREE.Color(css.getPropertyValue("--accent").trim() || "#B8A2F0");
      const warm = new THREE.Color("#F2C35B"), green = new THREE.Color("#7FD99A");

      try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" }); }
      catch { return; } // no WebGL: the page simply shows the screenshots
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
      camera.position.set(0, 0, 9);

      const world = new THREE.Group(); scene.add(world);

      // Wireframe globe
      const globe = new THREE.LineSegments(
        new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(2.6, 2)),
        new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: 0.3 })
      );
      world.add(globe);
      // Soft core
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.9, 32, 32), new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.18 }));
      world.add(core);

      // Three tilted orbits of "source" dots
      const orbits = [];
      [[3.4, 0.5, 0.2, accent, 6], [4.1, -0.7, 0.9, warm, 5], [3.8, 1.2, -0.6, green, 4]].forEach(([r, tx, tz, col, count], k) => {
        const g = new THREE.Group(); g.rotation.set(tx, 0, tz); world.add(g);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.008, 6, 160), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35 }));
        g.add(ring);
        const dots = [];
        for (let i = 0; i < count; i++) {
          const d = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 16), new THREE.MeshBasicMaterial({ color: col }));
          d.userData = { a: (i / count) * Math.PI * 2, r, speed: 0.18 + k * 0.05 };
          g.add(d); dots.push(d);
        }
        orbits.push({ g, dots, col });
      });

      // Pulses: a short line from a dot to the core, fading
      const pulseMat = (col) => new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0 });
      const pulses = orbits.flatMap((o) => o.dots.slice(0, 2).map((d) => {
        const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
        const line = new THREE.Line(geo, pulseMat(o.col)); o.g.add(line);
        return { line, dot: d, phase: Math.random() * 6 };
      }));

      // Star dust
      const N = 260, pos = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) { const r = 4.5 + Math.random() * 4, t = Math.random() * Math.PI * 2, p = Math.acos(2 * Math.random() - 1); pos.set([r * Math.sin(p) * Math.cos(t), r * Math.sin(p) * Math.sin(t), r * Math.cos(p) - 2], i * 3); }
      const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: accent, size: 0.035, transparent: true, opacity: 0.55 }));
      scene.add(dust);

      const resize = () => {
        const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
        renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
      };
      resize();
      const ro = new ResizeObserver(resize); ro.observe(canvas);

      let visible = true;
      const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !reduce) loop(); });
      io.observe(canvas);

      const clock = new THREE.Clock();
      let t = 0;
      const draw = () => {
        world.rotation.y = t * 0.12 + Number(el.dataset.px || 0) * 0.5;
        world.rotation.x = 0.25 + Number(el.dataset.py || 0) * 0.3;
        globe.rotation.z = t * 0.05;
        dust.rotation.y = -t * 0.02;
        core.scale.setScalar(1 + Math.sin(t * 1.6) * 0.06);
        orbits.forEach((o) => o.dots.forEach((d) => { const a = d.userData.a + t * d.userData.speed; d.position.set(Math.cos(a) * d.userData.r, Math.sin(a) * d.userData.r, 0); }));
        pulses.forEach((p) => {
          const k = ((t + p.phase) % 4) / 4; // 0..1 every 4s
          const arr = p.line.geometry.attributes.position.array;
          const head = Math.min(1, k * 2.2), tail = Math.max(0, k * 2.2 - 0.35);
          arr[0] = p.dot.position.x * (1 - tail); arr[1] = p.dot.position.y * (1 - tail); arr[2] = 0;
          arr[3] = p.dot.position.x * (1 - head); arr[4] = p.dot.position.y * (1 - head); arr[5] = 0;
          p.line.geometry.attributes.position.needsUpdate = true;
          p.line.material.opacity = k < 0.45 ? 0.8 * Math.sin((k / 0.45) * Math.PI) : 0;
        });
        renderer.render(scene, camera);
      };
      function loop() {
        cancelAnimationFrame(raf);
        const step = () => { if (stop || !visible) return; t += Math.min(clock.getDelta(), 0.05); draw(); raf = requestAnimationFrame(step); };
        clock.getDelta(); raf = requestAnimationFrame(step);
      }
      t = 2.2; draw();
      if (!reduce) loop();
      canvas.classList.add("on");

      cleanup = () => { ro.disconnect(); io.disconnect(); renderer.dispose(); };
    });

    return () => { stop = true; cancelAnimationFrame(raf); cleanup(); el.removeEventListener("pointermove", onMove); el.removeEventListener("pointerleave", onLeave); };
  }, []);

  return (
    <div className="lp-hero-art" ref={wrap}>
      <canvas className="lp-3d" ref={canvasRef} aria-hidden="true" />
      <div className="lp-tilt">{children}</div>
    </div>
  );
}
