'use client';
import { useEffect, useRef } from 'react';
import type * as THREE from 'three';
import '@/styles/music-background.scss';

// Set true to restore the retained Three.js scene instead of concept 3.
const THREE_BACKGROUND_ENABLED = false;

export function MusicBackground({ subdued = false }: { subdued?: boolean }) {
  if (THREE_BACKGROUND_ENABLED) return <ThreeMusicBackground subdued={subdued} />;
  return (
    <div className="migrated-music-background" aria-hidden="true">
      <div className="music-background__profile" />
    </div>
  );
}

/** Faithful Three.js scene migration of Angular MusicBackgroundComponent. */
function ThreeMusicBackground({ subdued = false }: { subdued?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let mounted = true;
    let raf = 0;
    let renderer: THREE.WebGLRenderer | undefined;
    let resizeObserver: ResizeObserver | undefined;
    let themeObserver: MutationObserver | undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const cleanups: (() => void)[] = [];
    (async () => {
      const T = await import('three');
      if (!mounted) return;
      try {
        const scene = new T.Scene();
        const camera = new T.PerspectiveCamera(42, 1, 0.1, 100);
        camera.position.set(0, 0, 12);
        renderer = new T.WebGLRenderer({
          alpha: true,
          antialias: true,
          canvas,
          powerPreference: 'low-power',
        });
        renderer.setClearAlpha(0);
        const count = window.matchMedia('(max-width: 47.99rem)').matches ? 280 : 760;
        const positions = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          const index = i * 3,
            angle = Math.random() * Math.PI * 2,
            radius = 1.6 + Math.random() * 8.6;
          positions[index] = Math.cos(angle) * radius;
          positions[index + 1] = Math.sin(angle) * radius * 0.58;
          positions[index + 2] = (Math.random() - 0.5) * 4;
        }
        const geometry = new T.BufferGeometry();
        geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
        const particlesMat = new T.PointsMaterial({
          depthWrite: false,
          opacity: 0.62,
          size: 0.065,
          sizeAttenuation: true,
          transparent: true,
          blending: T.AdditiveBlending,
        });
        const particles = new T.Points(geometry, particlesMat);
        particles.rotation.x = -0.12;
        scene.add(particles);
        const waveLines: { line: THREE.Line; xs: Float32Array }[] = [];
        for (let j = 0; j < 3; j++) {
          const segments = 120,
            p = new Float32Array((segments + 1) * 3),
            xs = new Float32Array(segments + 1);
          for (let i = 0; i <= segments; i++) {
            const x = -10 + (i / segments) * 20;
            xs[i] = x;
            p[i * 3] = x;
            p[i * 3 + 2] = j * -0.8;
          }
          const g = new T.BufferGeometry();
          g.setAttribute('position', new T.BufferAttribute(p, 3));
          const m = new T.LineBasicMaterial({
            depthWrite: false,
            opacity: j === 1 ? 0.58 : 0.4,
            transparent: true,
            blending: T.AdditiveBlending,
          });
          const line = new T.Line(g, m);
          line.position.y = (j - 1) * 1.55;
          line.rotation.z = (j - 1) * 0.04;
          waveLines.push({ line, xs });
          scene.add(line);
        }
        const orbits: THREE.LineLoop[] = [];
        for (let j = 0; j < 2; j++) {
          const segments = 160,
            p = new Float32Array(segments * 3),
            radius = 3.2 + j * 1.7;
          for (let i = 0; i < segments; i++) {
            const angle = (i / segments) * Math.PI * 2;
            p[i * 3] = Math.cos(angle) * radius;
            p[i * 3 + 1] = Math.sin(angle) * radius * 0.52;
            p[i * 3 + 2] = -1.2 - j * 0.65;
          }
          const g = new T.BufferGeometry();
          g.setAttribute('position', new T.BufferAttribute(p, 3));
          const m = new T.LineBasicMaterial({
            depthWrite: false,
            opacity: 0.42,
            transparent: true,
            blending: T.AdditiveBlending,
          });
          const orbit = new T.LineLoop(g, m);
          orbit.position.set(j === 0 ? -4.8 : 5.6, j === 0 ? 1.7 : -2.4, 0);
          orbit.rotation.z = j === 0 ? -0.28 : 0.34;
          orbits.push(orbit);
          scene.add(orbit);
        }
        const updateTheme = () => {
          const style = getComputedStyle(document.documentElement);
          const primary = style.getPropertyValue('--color-primary').trim(),
            accent = style.getPropertyValue('--color-accent').trim();
          particlesMat.color.set(primary);
          waveLines.forEach(({ line }, i) =>
            (line.material as THREE.LineBasicMaterial).color.set(i === 1 ? accent : primary),
          );
          orbits.forEach((o, i) =>
            (o.material as THREE.LineBasicMaterial).color.set(i === 0 ? primary : accent),
          );
        };
        const render = (time: number) => {
          if (!renderer) return;
          const elapsed = time * 0.00035;
          particles.rotation.z = elapsed;
          particles.rotation.y = Math.sin(elapsed * 0.7) * 0.14;
          waveLines.forEach(({ line, xs }, j) => {
            const pos = line.geometry.getAttribute('position') as THREE.BufferAttribute;
            for (let i = 0; i < pos.count; i++) {
              const x = xs[i],
                wave = Math.sin(x * 0.72 + elapsed * (j + 1) * 2.6),
                harmonic = Math.cos(x * 1.36 - elapsed * 1.7) * 0.24;
              pos.setY(i, wave * (0.3 + j * 0.08) + harmonic);
            }
            pos.needsUpdate = true;
          });
          orbits.forEach((o, j) => {
            o.rotation.z += (j === 0 ? 1 : -1) * 0.0008;
            o.scale.setScalar(1 + Math.sin(elapsed * 3 + j) * 0.035);
          });
          renderer.render(scene, camera);
        };
        const animate = (time: number) => {
          render(time);
          raf = requestAnimationFrame(animate);
        };
        const onResize = () => {
          const { width, height } = canvas.getBoundingClientRect();
          if (!width || !height || !renderer) return;
          const mobile = window.matchMedia('(max-width:47.99rem)').matches;
          renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.25 : 1.5));
          renderer.setSize(width, height, false);
          camera.aspect = width / height;
          camera.updateProjectionMatrix();
          render(0);
        };
        const onMotion = () => {
          cancelAnimationFrame(raf);
          raf = 0;
          render(0);
          if (!mq.matches) raf = requestAnimationFrame(animate);
        };
        resizeObserver = new ResizeObserver(onResize);
        resizeObserver.observe(canvas);
        themeObserver = new MutationObserver(() => {
          updateTheme();
          render(0);
        });
        themeObserver.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ['data-theme'],
        });
        mq.addEventListener('change', onMotion);
        cleanups.push(() => {
          mq.removeEventListener('change', onMotion);
          geometry.dispose();
          particlesMat.dispose();
          waveLines.forEach(({ line }) => {
            line.geometry.dispose();
            (line.material as THREE.Material).dispose();
          });
          orbits.forEach((o) => {
            o.geometry.dispose();
            (o.material as THREE.Material).dispose();
          });
          renderer?.dispose();
        });
        updateTheme();
        onResize();
        if (!mq.matches) raf = requestAnimationFrame(animate);
      } catch {
        canvas.hidden = true;
      }
    })();
    return () => {
      mounted = false;
      cancelAnimationFrame(raf);
      resizeObserver?.disconnect();
      themeObserver?.disconnect();
      cleanups.forEach((fn) => fn());
    };
  }, []);
  return (
    <div className="migrated-music-background" aria-hidden="true">
      <canvas
        ref={canvasRef}
        className={
          'music-background__canvas ' + (subdued ? 'music-background__canvas--subdued' : '')
        }
      />
    </div>
  );
}
