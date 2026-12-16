import { useEffect, useRef } from 'react'
import * as THREE from 'three'

/*
  Low-poly 3D night street for the login screen (three.js, WebGL).
  A garbage truck drives a loop around a block; as it passes each bin, the bin's fill drops back to empty,
  then slowly refills (green-blue, amber, red). Pure illustration: no data, no numbers on screen.
  The camera orbits slowly and leans toward the pointer. Under reduced motion it renders one still frame.
*/

const C = {
  ground: 0x0d1a3a, road: 0x16295a, line: 0xfacc15, block: 0x13244f,
  building: [0x1b2f63, 0x203a78, 0x172a58], window: 0xfde68a,
  truck: 0xfacc15, stripe: 0x1d4ed8, cab: 0xf1f5f9, bin: 0x0f1f45,
  ok: new THREE.Color(0x38bdf8), mid: new THREE.Color(0xf59e0b), full: new THREE.Color(0xef4444),
}

function fillColor(f: number) {
  return f < 0.5 ? C.ok.clone().lerp(C.mid, f / 0.5) : C.mid.clone().lerp(C.full, (f - 0.5) / 0.5)
}

function building(w: number, d: number, h: number, color: number) {
  const g = new THREE.Group()
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.9 }))
  body.position.y = h / 2
  body.castShadow = true
  g.add(body)
  // lit windows on the two faces that look at the street
  const winMat = new THREE.MeshBasicMaterial({ color: C.window })
  const offMat = new THREE.MeshBasicMaterial({ color: 0x24366b })
  const geo = new THREE.PlaneGeometry(0.22, 0.3)
  for (let y = 0.6; y < h - 0.3; y += 0.6) {
    for (let x = -w / 2 + 0.35; x < w / 2 - 0.2; x += 0.5) {
      for (const side of [1, -1]) {
        const m = new THREE.Mesh(geo, Math.random() > 0.35 ? winMat : offMat)
        m.position.set(x, y, side * (d / 2 + 0.01))
        if (side < 0) m.rotation.y = Math.PI
        g.add(m)
      }
    }
  }
  return g
}

function truck() {
  const g = new THREE.Group()
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.8, 0.8), new THREE.MeshStandardMaterial({ color: C.truck, roughness: 0.5 }))
  body.position.set(-0.2, 0.62, 0)
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.12, 0.82), new THREE.MeshStandardMaterial({ color: C.stripe }))
  stripe.position.set(-0.2, 0.5, 0)
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.62, 0.78), new THREE.MeshStandardMaterial({ color: C.cab, roughness: 0.4 }))
  cab.position.set(0.82, 0.53, 0)
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.25, 0.66), new THREE.MeshStandardMaterial({ color: 0x0a1530, metalness: 0.6, roughness: 0.2 }))
  glass.position.set(1.1, 0.68, 0)
  const lamp = new THREE.PointLight(0xfff3c4, 3, 4)
  lamp.position.set(1.4, 0.5, 0)
  g.add(body, stripe, cab, glass, lamp)
  const wheelGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.12, 16)
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0a0f1f })
  for (const x of [-0.6, 0.2, 0.82]) for (const z of [-0.42, 0.42]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat)
    w.rotation.x = Math.PI / 2
    w.position.set(x, 0.17, z)
    g.add(w)
  }
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true })
  return g
}

type Bin = { fill: THREE.Mesh; mat: THREE.MeshStandardMaterial; level: number; rate: number; t: number }

function bin(level: number): { group: THREE.Group; bin: Bin } {
  const g = new THREE.Group()
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.7, 20, 1, true),
    new THREE.MeshStandardMaterial({ color: C.bin, transparent: true, opacity: 0.45, side: THREE.DoubleSide }))
  shell.position.y = 0.35
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.05, 20), new THREE.MeshStandardMaterial({ color: 0x1d4ed8 }))
  lid.position.y = 0.72
  const mat = new THREE.MeshStandardMaterial({ color: fillColor(level), emissive: fillColor(level), emissiveIntensity: 0.35 })
  const fill = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.2, 1, 20), mat)
  g.add(shell, lid, fill)
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true })
  return { group: g, bin: { fill, mat, level, rate: 0.03 + Math.random() * 0.03, t: 0 } }
}

function setLevel(b: Bin) {
  const h = Math.max(0.02, b.level * 0.66)
  b.fill.scale.y = h
  b.fill.position.y = h / 2 + 0.01
  const col = fillColor(b.level)
  b.mat.color.copy(col)
  b.mat.emissive.copy(col)
}

export function City3D({ className = '' }: { className?: string }) {
  const host = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = host.current
    if (!el) return
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    } catch {
      return // no WebGL: the navy panel stays as it is
    }
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    el.appendChild(renderer.domElement)
    renderer.domElement.setAttribute('aria-hidden', 'true')

    const scene = new THREE.Scene()
    scene.fog = new THREE.Fog(0x0a1530, 22, 42)
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100)

    scene.add(new THREE.HemisphereLight(0x8fb4ff, 0x0a1530, 0.9))
    const moon = new THREE.DirectionalLight(0xc7d7ff, 1.4)
    moon.position.set(-6, 10, 4)
    moon.castShadow = true
    moon.shadow.mapSize.set(1024, 1024)
    Object.assign(moon.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10 })
    scene.add(moon)

    // ground, a square road loop around one block, dashed centre line
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: C.ground }))
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    scene.add(ground)
    const R = 4.2 // half size of the loop
    const road = new THREE.Mesh(new THREE.RingGeometry(R - 0.75, R + 0.75, 4, 1), new THREE.MeshStandardMaterial({ color: C.road, roughness: 1 }))
    road.rotation.set(-Math.PI / 2, 0, Math.PI / 4)
    road.scale.setScalar(Math.SQRT2)
    road.position.y = 0.01
    road.receiveShadow = true
    scene.add(road)
    const dashMat = new THREE.MeshBasicMaterial({ color: C.line })
    for (let i = -R + 0.4; i < R; i += 0.9) {
      for (const [x, z, rot] of [[i, R, 0], [i, -R, 0], [R, i, 1], [-R, i, 1]] as const) {
        const d = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.06), dashMat)
        d.rotation.set(-Math.PI / 2, 0, rot ? Math.PI / 2 : 0)
        d.position.set(x, 0.02, z)
        scene.add(d)
      }
    }

    // buildings inside and outside the loop
    const spots: [number, number, number, number, number][] = [
      [-1.6, -1.6, 1.6, 1.4, 2.6], [1.5, -1.5, 1.4, 1.6, 3.6], [-1.5, 1.6, 1.5, 1.3, 1.8], [1.6, 1.5, 1.3, 1.4, 2.4],
      [-7, -6, 2, 1.6, 4.2], [-7, -2.5, 1.6, 1.8, 2.4], [-7, 1.5, 1.8, 1.6, 3.2], [-7, 5.5, 2, 1.8, 2],
      [7, -5.5, 1.8, 1.8, 3], [7, -1.5, 1.6, 1.6, 4.6], [7, 2.5, 2, 1.6, 2.2], [7, 6, 1.8, 2, 3.4],
      [-3, -7.2, 2.2, 1.6, 2.8], [1, -7.2, 1.8, 1.6, 3.8], [4.5, -7.2, 1.6, 1.6, 2], [-2.5, 7.2, 2, 1.6, 3], [2.5, 7.2, 2, 1.6, 2.4],
    ]
    spots.forEach(([x, z, w, d, h], i) => {
      const b = building(w, d, h, C.building[i % 3])
      b.position.set(x, 0, z)
      b.lookAt(0, 0, 0)
      b.rotation.set(0, Math.round(b.rotation.y / (Math.PI / 2)) * (Math.PI / 2), 0)
      scene.add(b)
    })

    // bins on the pavement along the loop
    const binAt: { pos: number; b: Bin }[] = []
    const perim = 8 * R
    const pointAt = (s: number) => {
      s = ((s % perim) + perim) % perim
      const side = Math.floor(s / (2 * R)), u = s % (2 * R) - R
      return side === 0 ? { x: u, z: -R, a: 0 } : side === 1 ? { x: R, z: u, a: -Math.PI / 2 }
        : side === 2 ? { x: -u, z: R, a: Math.PI } : { x: -R, z: -u, a: Math.PI / 2 }
    }
    ;[2, 6.5, 11, 15.5, 20, 25, 29.5].forEach((s, i) => {
      const p = pointAt(s)
      const { group, bin: b } = bin([0.2, 0.55, 0.85, 0.35, 0.7, 0.1, 0.95][i])
      const out = 1.05 // outside edge of the road
      const nx = p.a === 0 ? 0 : p.a === Math.PI ? 0 : p.a < 0 ? 1 : -1
      const nz = p.a === 0 ? -1 : p.a === Math.PI ? 1 : 0
      group.position.set(p.x + nx * out, 0, p.z + nz * out)
      group.scale.setScalar(1.7)
      setLevel(b)
      scene.add(group)
      binAt.push({ pos: s, b })
    })

    const t = truck()
    scene.add(t)

    // pointer lean
    let px = 0, py = 0
    const onMove = (e: PointerEvent) => {
      px = (e.clientX / innerWidth) * 2 - 1
      py = (e.clientY / innerHeight) * 2 - 1
    }
    addEventListener('pointermove', onMove)

    const resize = () => {
      const w = el.clientWidth || 1, h = el.clientHeight || 1
      renderer.setSize(w, h, false)
      renderer.domElement.style.width = '100%'
      renderer.domElement.style.height = '100%'
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    const ro = new ResizeObserver(resize)
    ro.observe(el)
    resize()

    let truckS = 0, angle = 0.6, raf = 0, last = performance.now()
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      truckS += dt * 2.2
      angle += dt * 0.05
      const p = pointAt(truckS)
      t.position.set(p.x, 0, p.z)
      t.rotation.y = p.a
      for (const { pos, b } of binAt) {
        const dist = Math.abs((((truckS - pos) % perim) + perim) % perim)
        if (dist < 0.3 && b.level > 0.15) b.level = 0.04 // truck empties it on the way past
        else b.level = Math.min(1, b.level + b.rate * dt)
        setLevel(b)
      }
      const r = 20
      camera.position.set(Math.cos(angle + px * 0.25) * r, 13 - py * 1.5, Math.sin(angle + px * 0.25) * r)
      camera.lookAt(0, -1.5, 0)
      renderer.render(scene, camera)
      if (!still) raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(raf)
      removeEventListener('pointermove', onMove)
      ro.disconnect()
      scene.traverse((o) => {
        const m = o as THREE.Mesh
        if (m.isMesh) {
          m.geometry.dispose()
          ;(Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose())
        }
      })
      renderer.dispose()
      el.removeChild(renderer.domElement)
    }
  }, [])

  return <div ref={host} className={className} />
}

export default City3D
