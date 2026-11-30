"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";

export function ArcHeroCore3D({
  pointerOffset = { x: 0, y: 0 },
  size = "hero",
}: {
  pointerOffset?: { x: number; y: number };
  size?: "hero" | "ambient";
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef(pointerOffset);
  const [webglFallback, setWebglFallback] = useState(false);

  useEffect(() => {
    pointerRef.current = pointerOffset;
  }, [pointerOffset]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglFallback(true);
      return;
    }

    const width = container.clientWidth || 380;
    const height = container.clientHeight || 380;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(0, 0, 6.4);

    const group = new THREE.Group();
    scene.add(group);

    // Delicate warm-white wireframe geometry
    const coreGeo = new THREE.IcosahedronGeometry(1.1, 1);
    const coreWire = new THREE.WireframeGeometry(coreGeo);
    const coreMat = new THREE.LineBasicMaterial({
      color: 0xe8e2dc,
      transparent: true,
      opacity: size === "ambient" ? 0.22 : 0.34,
    });
    const coreMesh = new THREE.LineSegments(coreWire, coreMat);
    group.add(coreMesh);

    const innerGeo = new THREE.OctahedronGeometry(0.6, 0);
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xb8a5db,
      wireframe: true,
      transparent: true,
      opacity: size === "ambient" ? 0.22 : 0.32,
    });
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    group.add(innerMesh);

    // Slow champagne & dusty-lavender orbital rings
    const ringConfigs = [
      { radius: 1.72, tube: 0.009, color: 0xc9b8a7, opacity: 0.36, rotX: 1.05, rotY: 0.35 },
      { radius: 2.08, tube: 0.008, color: 0xb8a5db, opacity: 0.28, rotX: -0.78, rotY: 0.85 },
      { radius: 2.4, tube: 0.007, color: 0xe8bfa9, opacity: 0.22, rotX: 0.42, rotY: -1.1 },
    ];

    const rings: THREE.Mesh[] = ringConfigs.map((rc) => {
      const geo = new THREE.TorusGeometry(rc.radius, rc.tube, 12, 96);
      const mat = new THREE.MeshBasicMaterial({
        color: rc.color,
        transparent: true,
        opacity: size === "ambient" ? rc.opacity * 0.65 : rc.opacity,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.set(rc.rotX, rc.rotY, 0);
      group.add(mesh);
      return mesh;
    });

    // Tiny muted warm nodes
    const particleCount = 85;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 1.5 + Math.random() * 1.4;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: 0xf1ece7,
      size: 0.025,
      transparent: true,
      opacity: size === "ambient" ? 0.26 : 0.4,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    group.add(particles);

    let rafId = 0;
    const clock = new THREE.Clock();

    const renderFrame = () => {
      const t = clock.getElapsedTime();
      if (!prefersReduced) {
        coreMesh.rotation.y = t * 0.1;
        coreMesh.rotation.x = t * 0.06;
        innerMesh.rotation.y = -t * 0.15;
        rings[0].rotation.z = t * 0.09;
        rings[1].rotation.z = -t * 0.07;
        rings[2].rotation.z = t * 0.05;
        particles.rotation.y = t * 0.02;
      }

      const targetX = pointerRef.current.y * 0.16;
      const targetY = pointerRef.current.x * 0.2;
      group.rotation.x += (targetX - group.rotation.x) * 0.04;
      group.rotation.y += (targetY - group.rotation.y) * 0.04;

      renderer?.render(scene, camera);
      if (!prefersReduced) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();

    const handleResize = () => {
      if (!container || !renderer) return;
      const w = container.clientWidth || 380;
      const h = container.clientHeight || 380;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      cancelAnimationFrame(rafId);
      coreGeo.dispose();
      coreWire.dispose();
      coreMat.dispose();
      innerGeo.dispose();
      innerMat.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      rings.forEach((r) => {
        r.geometry.dispose();
        (r.material as THREE.Material).dispose();
      });
      renderer?.dispose();
    };
  }, [size]);

  const sizeClasses =
    size === "ambient"
      ? "h-[230px] w-[230px] sm:h-[290px] sm:w-[290px]"
      : "h-[290px] w-[290px] sm:h-[380px] sm:w-[380px] lg:h-[420px] lg:w-[420px]";

  if (webglFallback) {
    return (
      <div className={`relative flex items-center justify-center ${sizeClasses}`}>
        <div className="absolute inset-8 rounded-full border border-[#C9B8A7]/25 bg-[radial-gradient(circle,rgba(232,191,169,0.12),transparent_70%)]" />
        <div className="absolute inset-16 rounded-full border border-[#B8A5DB]/25" />
        <div className="h-20 w-20 rotate-45 rounded-2xl border border-[#E8E2DC]/25 bg-[#35312F]/60" />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`pointer-events-none ${sizeClasses}`}
      aria-hidden="true"
    />
  );
}
