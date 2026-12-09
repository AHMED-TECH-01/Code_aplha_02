'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { ChevronDown, ChevronUp, Layers, Maximize2, Minimize2, RotateCcw } from 'lucide-react';
import type { BoardColumnItem, TaskItem, TaskPriority } from '@/types/domain';
import { PriorityIndicator } from '@/components/ui/PriorityIndicator';

type CameraPreset = 'overview' | 'columns' | 'core' | 'top';
type StudioTheme = 'obsidian' | 'architectural';

const _vec3 = new THREE.Vector3();
const _targetCam = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _color = new THREE.Color();

const PRIORITY_COLORS: Record<TaskPriority, number> = {
  URGENT: 0xdc2626,
  HIGH: 0xd97706,
  MEDIUM: 0x2563eb,
  LOW: 0x64748b,
};

function createStudioFloorTexture(dark: boolean): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = dark ? '#111827' : '#e7eaef';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = dark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(71, 85, 105, 0.14)';
  ctx.lineWidth = 1;
  const step = 64;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  ctx.strokeStyle = dark ? 'rgba(59, 130, 246, 0.25)' : 'rgba(37, 99, 235, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    4,
    size / 2,
    size / 2,
    size / 2
  );
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

function createRoundedBoxShape(w: number, d: number, r: number): THREE.Shape {
  const shape = new THREE.Shape();
  const hw = w / 2;
  const hd = d / 2;
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
  return shape;
}

export function SpatialProject3D({
  projectName,
  columns,
  tasks,
  onSelectTask,
}: {
  projectName: string;
  columns: BoardColumnItem[];
  tasks: TaskItem[];
  onSelectTask: (taskId: string) => void;
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onSelectTaskRef = useRef(onSelectTask);

  const [preset, setPreset] = useState<CameraPreset>('overview');
  const [studioTheme, setStudioTheme] = useState<StudioTheme>('obsidian');
  const [stackSpread, setStackSpread] = useState<number>(1.0);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [hoveredTask, setHoveredTask] = useState<TaskItem | null>(null);
  const [webglLost, setWebglLost] = useState(false);

  const presetRef = useRef<{ active: boolean; cam: [number, number, number]; look: [number, number, number] }>({
    active: false,
    cam: [0, 9.5, 16.5],
    look: [0, 1.8, 0],
  });
  const spreadRef = useRef(stackSpread);
  const themeRef = useRef(studioTheme);

  useEffect(() => {
    onSelectTaskRef.current = onSelectTask;
  }, [onSelectTask]);

  useEffect(() => {
    spreadRef.current = stackSpread;
  }, [stackSpread]);

  useEffect(() => {
    themeRef.current = studioTheme;
  }, [studioTheme]);

  const applyCameraPreset = (next: CameraPreset) => {
    setPreset(next);
    presetRef.current.active = true;
    switch (next) {
      case 'overview':
        presetRef.current.cam = [0, 9.5, 16.5];
        presetRef.current.look = [0, 1.8, 0];
        break;
      case 'columns':
        presetRef.current.cam = [9.5, 5.8, 12.5];
        presetRef.current.look = [0, 2.2, 2.2];
        break;
      case 'core':
        presetRef.current.cam = [3.6, 3.8, 5.2];
        presetRef.current.look = [0, 2.4, -3.4];
        break;
      case 'top':
        presetRef.current.cam = [0, 19, 3.2];
        presetRef.current.look = [0, 0, 0.5];
        break;
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // 1. Software WebGL detection
    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || 1000;
    const height = container.clientHeight || 600;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      setWebglLost(true);
    };
    const onContextRestored = () => {
      setWebglLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    const isDark = themeRef.current === 'obsidian';
    const bgColor = isDark ? 0x0f172a : 0xeef1f5;
    scene.background = new THREE.Color(bgColor);
    scene.fog = new THREE.FogExp2(bgColor, 0.022);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 160);
    camera.position.set(0, 9.5, 16.5);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.minDistance = 4;
    controls.maxDistance = 32;
    controls.target.set(0, 1.8, 0);

    controls.addEventListener('start', () => {
      presetRef.current.active = false;
    });

    // Studio 3-point lighting + RectAreaLight softbox
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, isDark ? 0x1e293b : 0x64748b, 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.85);
    keyLight.position.set(10, 16, 11);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 42;
    const d = 15;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.85);
    rimLight.position.set(-10, 8, -12);
    scene.add(rimLight);

    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softbox = new THREE.RectAreaLight(0xffffff, 2.6, 12, 4);
      softbox.position.set(0, 11, 5);
      softbox.lookAt(0, 1.5, 0);
      scene.add(softbox);
    }

    // Ground plane with procedural grid CanvasTexture
    const floorTex = createStudioFloorTexture(isDark);
    floorTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const floorGeo = new THREE.PlaneGeometry(90, 90);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.78,
      metalness: 0.12,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    // InstancedMesh grid nodes (>20 items)
    const nodeGeo = new THREE.CylinderGeometry(0.04, 0.05, 0.04, 10);
    const nodeMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      roughness: 0.35,
      metalness: 0.75,
    });
    const gridCountSide = 7;
    const nodeInstanced = new THREE.InstancedMesh(
      nodeGeo,
      nodeMat,
      gridCountSide * gridCountSide
    );
    let nIdx = 0;
    for (let gx = -3; gx <= 3; gx++) {
      for (let gz = -3; gz <= 3; gz++) {
        _mat4.makeTranslation(gx * 3.2, 0.02, gz * 3.2);
        nodeInstanced.setMatrixAt(nIdx, _mat4);
        _color.setHex((gx + gz) % 2 === 0 ? 0x3b82f6 : 0x64748b);
        nodeInstanced.setColorAt(nIdx, _color);
        nIdx++;
      }
    }
    nodeInstanced.instanceMatrix.needsUpdate = true;
    if (nodeInstanced.instanceColor) nodeInstanced.instanceColor.needsUpdate = true;
    nodeInstanced.computeBoundingSphere();
    scene.add(nodeInstanced);

    const contactShadowTex = createContactShadowTexture();
    const contactShadowGeo = new THREE.PlaneGeometry(2.8, 2.8);
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.45,
    });

    // Shared disposal tracking
    const disposables: Array<{ dispose: () => void }> = [
      envTex,
      floorTex,
      floorGeo,
      floorMat,
      nodeGeo,
      nodeMat,
      contactShadowTex,
      contactShadowGeo,
      contactShadowMat,
    ];

    // Central Milestone Core Hub (6-part composite procedural model grounded at y=0)
    const doneCount = tasks.filter((t) => t.status === 'DONE').length;
    const completionRatio = tasks.length > 0 ? doneCount / tasks.length : 0;

    const coreGroup = new THREE.Group();
    coreGroup.position.set(0, 0, -4.2);

    const lathePts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(1.45, 0),
      new THREE.Vector2(1.45, 0.16),
      new THREE.Vector2(1.1, 0.28),
      new THREE.Vector2(0.85, 0.36),
      new THREE.Vector2(0.65, 0.95),
      new THREE.Vector2(0.45, 1.1),
      new THREE.Vector2(0, 1.1),
    ];
    const plinthGeo = new THREE.LatheGeometry(lathePts, 32);
    plinthGeo.computeTangents();
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.58,
      metalness: 0.72,
    });
    const plinthMesh = new THREE.Mesh(plinthGeo, plinthMat);
    plinthMesh.castShadow = true;
    plinthMesh.receiveShadow = true;
    coreGroup.add(plinthMesh);

    const coreShadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
    coreShadow.rotation.x = -Math.PI / 2;
    coreShadow.position.y = 0.015;
    coreShadow.scale.set(1.4, 1.4, 1);
    coreGroup.add(coreShadow);

    const outerGimbalGeo = new THREE.TorusGeometry(1.18, 0.075, 16, 48);
    const outerGimbalMat = new THREE.MeshPhysicalMaterial({
      color: 0x94a3b8,
      metalness: 0.94,
      roughness: 0.16,
      clearcoat: 0.6,
    });
    const outerGimbal = new THREE.Mesh(outerGimbalGeo, outerGimbalMat);
    outerGimbal.position.y = 2.45;
    outerGimbal.castShadow = true;
    coreGroup.add(outerGimbal);

    const innerGimbalGeo = new THREE.TorusGeometry(0.88, 0.06, 16, 42);
    const innerGimbalMat = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      metalness: 0.85,
      roughness: 0.22,
    });
    const innerGimbal = new THREE.Mesh(innerGimbalGeo, innerGimbalMat);
    innerGimbal.position.y = 2.45;
    innerGimbal.castShadow = true;
    coreGroup.add(innerGimbal);

    const coreGemGeo = new THREE.OctahedronGeometry(0.46, 0);
    const coreGemMat = new THREE.MeshPhysicalMaterial({
      color: completionRatio >= 0.8 ? 0x16a34a : 0x3b82f6,
      emissive: completionRatio >= 0.8 ? 0x064e3b : 0x1e3a8a,
      emissiveIntensity: 0.35 + completionRatio * 0.45,
      metalness: 0.2,
      roughness: 0.12,
      clearcoat: 1.0,
    });
    const coreGem = new THREE.Mesh(coreGemGeo, coreGemMat);
    coreGem.position.y = 2.45;
    coreGem.castShadow = true;
    coreGroup.add(coreGem);

    const crownRingGeo = new THREE.TorusGeometry(0.55, 0.04, 12, 32);
    const crownRing = new THREE.Mesh(crownRingGeo, outerGimbalMat);
    crownRing.rotation.x = Math.PI / 2;
    crownRing.position.y = 1.15;
    coreGroup.add(crownRing);

    scene.add(coreGroup);
    disposables.push(
      plinthGeo,
      plinthMat,
      outerGimbalGeo,
      outerGimbalMat,
      innerGimbalGeo,
      innerGimbalMat,
      coreGemGeo,
      coreGemMat,
      crownRingGeo
    );

    // Build Column Pylons + Task Modules
    const activeColumns = columns.length > 0 ? columns : [];
    const colSpacing = 3.6;
    const totalW = Math.max(0, (activeColumns.length - 1) * colSpacing);

    const baseShape = createRoundedBoxShape(2.5, 1.8, 0.18);
    const colBaseGeo = new THREE.ExtrudeGeometry(baseShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    colBaseGeo.rotateX(-Math.PI / 2);
    colBaseGeo.computeTangents();

    const colBaseMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x1e293b : 0xcbd5e1,
      roughness: 0.65,
      metalness: 0.25,
    });
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.25,
      metalness: 0.88,
    });
    const glassSpineMat = new THREE.MeshPhysicalMaterial({
      color: 0xe2e8f0,
      roughness: 0.12,
      metalness: 0.05,
      transmission: isSoftwareGl ? 0 : 0.72,
      transparent: true,
      opacity: isSoftwareGl ? 0.35 : 0.85,
      ior: 1.5,
      thickness: 0.4,
      depthWrite: false,
    });

    const taskShape = createRoundedBoxShape(1.9, 1.08, 0.12);
    const taskChassisGeo = new THREE.ExtrudeGeometry(taskShape, {
      depth: 0.36,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 2,
    });
    taskChassisGeo.rotateX(-Math.PI / 2);
    taskChassisGeo.computeTangents();

    const taskChassisMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0xf8fafc : 0xffffff,
      roughness: 0.68,
      metalness: 0.12,
    });
    const collarGeo = new THREE.BoxGeometry(1.98, 0.12, 1.16);
    const visorGeo = new THREE.BoxGeometry(1.3, 0.08, 0.16);
    const studGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.1, 12);
    const studMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.3,
      metalness: 0.8,
    });
    const proxyGeo = new THREE.BoxGeometry(2.1, 0.52, 1.25);
    const proxyMat = new THREE.MeshBasicMaterial({ visible: false });

    const priorityMats: Record<TaskPriority, THREE.MeshStandardMaterial> = {
      URGENT: new THREE.MeshStandardMaterial({
        color: PRIORITY_COLORS.URGENT,
        roughness: 0.22,
        metalness: 0.85,
      }),
      HIGH: new THREE.MeshStandardMaterial({
        color: PRIORITY_COLORS.HIGH,
        roughness: 0.24,
        metalness: 0.82,
      }),
      MEDIUM: new THREE.MeshStandardMaterial({
        color: PRIORITY_COLORS.MEDIUM,
        roughness: 0.24,
        metalness: 0.82,
      }),
      LOW: new THREE.MeshStandardMaterial({
        color: PRIORITY_COLORS.LOW,
        roughness: 0.32,
        metalness: 0.72,
      }),
    };

    const tubeMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      roughness: 0.35,
      metalness: 0.75,
    });

    disposables.push(
      colBaseGeo,
      colBaseMat,
      railMat,
      glassSpineMat,
      taskChassisGeo,
      taskChassisMat,
      collarGeo,
      visorGeo,
      studGeo,
      studMat,
      proxyGeo,
      proxyMat,
      tubeMat,
      ...Object.values(priorityMats)
    );

    const animatedTaskEntries: Array<{
      group: THREE.Group;
      baseY: number;
      stackIndex: number;
      task: TaskItem;
    }> = [];
    const clickableProxies: THREE.Mesh[] = [];

    activeColumns.forEach((col, colIdx) => {
      const cx = colIdx * colSpacing - totalW / 2;
      const cz = 1.6;
      const colTasks = tasks
        .filter((t) => t.columnId === col.id)
        .sort((a, b) => a.position - b.position);

      const pylonHeight = Math.max(3.6, 1.4 + colTasks.length * 0.85);
      const pylonGroup = new THREE.Group();
      pylonGroup.position.set(cx, 0, cz);

      // Part 1: Beveled plinth base
      const baseMesh = new THREE.Mesh(colBaseGeo, colBaseMat);
      baseMesh.position.y = 0.02;
      baseMesh.castShadow = true;
      baseMesh.receiveShadow = true;
      pylonGroup.add(baseMesh);

      // Part 2 & 3: Twin anodized rails
      const railGeo = new THREE.CylinderGeometry(0.06, 0.06, pylonHeight, 12);
      disposables.push(railGeo);
      const leftRail = new THREE.Mesh(railGeo, railMat);
      leftRail.position.set(-1.05, pylonHeight / 2 + 0.24, -0.72);
      leftRail.castShadow = true;
      const rightRail = new THREE.Mesh(railGeo, railMat);
      rightRail.position.set(1.05, pylonHeight / 2 + 0.24, -0.72);
      rightRail.castShadow = true;
      pylonGroup.add(leftRail, rightRail);

      // Part 4: Frosted glass spine
      const spineGeo = new THREE.BoxGeometry(2.04, pylonHeight - 0.2, 0.1);
      disposables.push(spineGeo);
      const spineMesh = new THREE.Mesh(spineGeo, glassSpineMat);
      spineMesh.position.set(0, pylonHeight / 2 + 0.24, -0.72);
      spineMesh.renderOrder = 2;
      pylonGroup.add(spineMesh);

      // Part 5: Brushed crown beam
      const crownGeo = new THREE.BoxGeometry(2.35, 0.22, 0.34);
      disposables.push(crownGeo);
      const crownMesh = new THREE.Mesh(crownGeo, railMat);
      crownMesh.position.set(0, pylonHeight + 0.28, -0.72);
      crownMesh.castShadow = true;
      pylonGroup.add(crownMesh);

      // Contact shadow
      const colShadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
      colShadow.rotation.x = -Math.PI / 2;
      colShadow.position.y = 0.015;
      pylonGroup.add(colShadow);

      // TubeGeometry arc to Milestone Core Hub
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(cx, pylonHeight + 0.32, cz - 0.72),
        new THREE.Vector3(cx * 0.5, pylonHeight + 1.0, -1.2),
        new THREE.Vector3(0, 2.45, -4.2),
      ]);
      const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.032, 8, false);
      disposables.push(tubeGeo);
      const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
      scene.add(tubeMesh);

      // Task Modules inside this column
      colTasks.forEach((task, tIdx) => {
        const taskGroup = new THREE.Group();
        const baseY = 0.36 + tIdx * 0.74;
        taskGroup.position.set(0, baseY, 0.05);

        const chassis = new THREE.Mesh(taskChassisGeo, taskChassisMat);
        chassis.castShadow = true;
        chassis.receiveShadow = true;
        taskGroup.add(chassis);

        const collar = new THREE.Mesh(collarGeo, priorityMats[task.priority]);
        collar.position.y = 0.08;
        collar.castShadow = true;
        taskGroup.add(collar);

        const visor = new THREE.Mesh(visorGeo, priorityMats[task.priority]);
        visor.position.set(0, 0.42, 0.35);
        taskGroup.add(visor);

        const studCount = Math.max(1, Math.min(3, task.assignees.length));
        for (let s = 0; s < studCount; s++) {
          const stud = new THREE.Mesh(studGeo, studMat);
          stud.position.set(-0.6 + s * 0.24, 0.42, -0.3);
          taskGroup.add(stud);
        }

        // Simplified raycast proxy on Layer 1
        const proxy = new THREE.Mesh(proxyGeo, proxyMat);
        proxy.position.set(0, 0.22, 0);
        proxy.layers.set(1);
        proxy.userData.task = task;
        taskGroup.add(proxy);
        clickableProxies.push(proxy);

        pylonGroup.add(taskGroup);
        animatedTaskEntries.push({
          group: taskGroup,
          baseY,
          stackIndex: tIdx,
          task,
        });
      });

      scene.add(pylonGroup);
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycaster restricted to Layer 1
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointerNdc = new THREE.Vector2();
    let lastHoverRay = 0;
    let pointerDownPos = { x: 0, y: 0 };

    const updateNdc = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
    };

    const onPointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverRay < 50) return;
      lastHoverRay = now;
      updateNdc(ev);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(clickableProxies, false);
      if (hits.length > 0) {
        const hitTask = hits[0].object.userData.task as TaskItem;
        renderer.domElement.style.cursor = 'pointer';
        setHoveredTask((prev) => (prev?.id === hitTask.id ? prev : hitTask));
      } else {
        renderer.domElement.style.cursor = 'grab';
        setHoveredTask((prev) => (prev ? null : prev));
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      const dx = ev.clientX - pointerDownPos.x;
      const dy = ev.clientY - pointerDownPos.y;
      if (Math.hypot(dx, dy) > 6) return; // was an orbit drag
      updateNdc(ev);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(clickableProxies, false);
      if (hits.length > 0) {
        const hitTask = hits[0].object.userData.task as TaskItem;
        onSelectTaskRef.current(hitTask.id);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 500;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Animation loop with software WebGL afterDraw pacing
    let disposed = false;
    let frameId = 0;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || !gl.fenceSync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();

      // Rotate Milestone Core Hub gimbals
      outerGimbal.rotation.y = elapsed * 0.45;
      outerGimbal.rotation.x = Math.sin(elapsed * 0.3) * 0.25;
      innerGimbal.rotation.z = -elapsed * 0.65;
      innerGimbal.rotation.x = Math.cos(elapsed * 0.4) * 0.35;
      coreGem.rotation.y = elapsed * 0.9;
      coreGem.position.y = 2.45 + Math.sin(elapsed * 1.4) * 0.07;

      // Exponentially damped stack spread
      const spreadFactor = spreadRef.current;
      const dampAlpha = 1 - Math.exp(-8 * dt);
      for (const entry of animatedTaskEntries) {
        const targetY = 0.36 + entry.stackIndex * 0.74 * spreadFactor;
        entry.group.position.y = THREE.MathUtils.lerp(
          entry.group.position.y,
          targetY,
          dampAlpha
        );
      }

      // Exponentially damped camera preset transition
      if (presetRef.current.active) {
        const camAlpha = 1 - Math.exp(-5.5 * dt);
        _targetCam.set(...presetRef.current.cam);
        _targetLook.set(...presetRef.current.look);
        camera.position.lerp(_targetCam, camAlpha);
        controls.target.lerp(_targetLook, camAlpha);
        if (
          camera.position.distanceTo(_targetCam) < 0.05 &&
          controls.target.distanceTo(_targetLook) < 0.05
        ) {
          presetRef.current.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      for (const item of disposables) {
        item.dispose();
      }
      renderer.dispose();
    };
  }, [columns, tasks, studioTheme]);

  const doneCount = tasks.filter((t) => t.status === 'DONE').length;
  const pct = tasks.length > 0 ? Math.round((doneCount / tasks.length) * 100) : 0;

  return (
    <div
      className={
        fullscreen
          ? 'fixed inset-0 z-40 h-screen w-screen overflow-hidden bg-[#0f172a]'
          : 'relative h-[640px] w-full overflow-hidden rounded-xl border border-zinc-200 bg-[#0f172a]'
      }
    >
      {/* Isolated WebGL Mount Container */}
      <div ref={mountRef} className="h-full w-full" />

      {webglLost && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-900 text-white p-6 text-center">
          <p className="text-sm font-semibold">3D WebGL context paused</p>
          <p className="mt-1 text-xs text-slate-300">
            Hardware graphics reset detected. Switch to Board or List view or reload to restore.
          </p>
        </div>
      )}

      {/* Minimal Top-Left Scene Title & Inspection Readout */}
      <div className="pointer-events-none absolute left-4 top-4 z-10 flex flex-col gap-2">
        <div className="pointer-events-auto rounded-lg border border-white/15 bg-slate-950/90 px-3.5 py-2 text-white shadow-md">
          <p className="text-xs font-semibold tracking-tight">{projectName} · 3D Sprint Topology</p>
          <p className="font-mono-tabular mt-0.5 text-[11px] text-slate-300">
            {doneCount}/{tasks.length} tasks completed ({pct}%) · {columns.length} stage pylons
          </p>
        </div>

        {hoveredTask && (
          <div className="pointer-events-none max-w-xs rounded-lg border border-white/15 bg-slate-950/95 px-3.5 py-2.5 text-white shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-tabular text-[11px] font-semibold text-blue-300">
                {hoveredTask.taskKey}
              </span>
              <PriorityIndicator priority={hoveredTask.priority} compact />
            </div>
            <p className="mt-1 text-xs font-medium leading-snug text-white">
              {hoveredTask.title}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">Click module to open task details</p>
          </div>
        )}
      </div>

      {/* Top-Right Fullscreen Button */}
      <div className="absolute right-4 top-4 z-10">
        <button
          type="button"
          onClick={() => setFullscreen((f) => !f)}
          aria-label={fullscreen ? 'Exit fullscreen 3D view' : 'Expand 3D view'}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-slate-950/90 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-900"
        >
          {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          <span>{fullscreen ? 'Exit Cinema' : 'Expand'}</span>
        </button>
      </div>

      {/* Collapsible Bottom Control Dock (Zero Backdrop-Filter over WebGL) */}
      <div className="absolute bottom-4 left-1/2 z-10 flex w-[min(900px,94vw)] -translate-x-1/2 flex-col items-center">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="mb-1.5 inline-flex items-center gap-1 rounded-md border border-white/15 bg-slate-950/90 px-3 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-900"
        >
          {dockCollapsed ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          <span>{dockCollapsed ? 'Show Controls (H)' : 'Hide Controls (H)'}</span>
        </button>

        {!dockCollapsed && (
          <div className="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-white/15 bg-slate-950/92 px-4 py-2.5 text-xs text-slate-100 shadow-xl">
            {/* Camera Presets */}
            <div className="flex items-center gap-1">
              {(
                [
                  ['overview', 'Overview'],
                  ['columns', 'Columns'],
                  ['core', 'Milestone Core'],
                  ['top', 'Top-Down'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => applyCameraPreset(id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                    preset === id
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Exploded Stack Spacing */}
            <div className="flex items-center gap-2">
              <Layers className="h-3.5 w-3.5 text-slate-400" />
              <label htmlFor="stack-spread" className="text-[11px] text-slate-300 whitespace-nowrap">
                Stack Spread
              </label>
              <input
                id="stack-spread"
                type="range"
                min={0.75}
                max={2.1}
                step={0.05}
                value={stackSpread}
                onChange={(e) => setStackSpread(Number(e.target.value))}
                className="w-24 accent-blue-500"
              />
            </div>

            {/* Studio Lighting / Environment Toggle */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setStudioTheme((t) => (t === 'obsidian' ? 'architectural' : 'obsidian'))
                }
                className="rounded-md border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/10 whitespace-nowrap"
              >
                {studioTheme === 'obsidian' ? 'Obsidian Studio' : 'Light Studio'}
              </button>
              <button
                type="button"
                onClick={() => applyCameraPreset('overview')}
                aria-label="Reset camera"
                className="rounded-md border border-white/15 bg-white/5 p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
