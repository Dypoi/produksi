import * as THREE from "three";
import { LIGHTS, LOOK, LightName } from "../videos/demo/lights";
import { CHAR, LFB, TONE, twoTone, untone } from "../videos/demo/shade";
import { NOINK } from "../videos/demo/ink";
import { blobMaterial, cardShade, CARD_K } from "../videos/demo/cardshade";
import { ctex, rep, rng, stoneHD, planksHD, cobbleHD, grassHD } from "../videos/demo/paint";
import {
  BANG_NIK_OUTFIT,
  BRO_KEVIN_OUTFIT,
  Expr,
  fxContact,
  Outfit,
  PAK_BUDI_OUTFIT,
  PAK_DARMA_OUTFIT,
  Pen,
  Prop,
  bodyFront,
} from "../videos/demo/toon";
import { cameraForShot } from "./camera";
import { clamp01, smooth } from "./timeline";
import { HostCharacter, Project, SubShot, UploadedImage } from "./types";

export type LoadedImageMap = Map<string, HTMLImageElement>;

const SU = 0.00216;
const HOST_GEO = (() => {
  const g = new THREE.PlaneGeometry(600 * SU, 1000 * SU);
  g.translate(0, (975 - 500) * SU, 0);
  return g;
})();
const UNIT_PLANE = new THREE.PlaneGeometry(1, 1);
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

const HOST_OUTFITS: Record<Exclude<HostCharacter, "none">, Outfit> = {
  budi: PAK_BUDI_OUTFIT,
  kevin: BRO_KEVIN_OUTFIT,
  darma: PAK_DARMA_OUTFIT,
  nik: BANG_NIK_OUTFIT,
};

const discTex = () =>
  ctex("projGlowDisc", 128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(0.35, "rgba(255,255,255,0.45)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
  });

const contactTex = (col: string) =>
  ctex(`projContact_${col}`, 128, 128, (g) => {
    fxContact(new Pen(g), col);
  });

/**
 * Lit 2.5D image cutout shader: menerima tint cahaya scene, visibilitas bayangan matahari nyata (LFB),
 * gradasi samping ke arah matahari di seluruh badan (bukan zona kepala toon), dan inner warm rim saat golden.
 */
function imageCutoutShade(m: THREE.MeshLambertMaterial) {
  m.emissive.set(0x000000);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, CHAR);
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform vec3 uCharTint; uniform float uCharShade; uniform vec3 uSideTint;",
      )
      .replace("#include <lights_fragment_begin>", "float sunVis = 1.0;\n" + LFB)
      .replace(
        "vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;",
        /* glsl */ `
        vec3 tintK = mix(vec3(1.0), uCharTint, 0.42);
        tintK /= pow(max(dot(tintK, vec3(0.2126, 0.7152, 0.0722)), 0.2), 0.65);
        vec3 outgoingLight = diffuseColor.rgb * tintK;
        #if NUM_DIR_LIGHTS > 0
        {
          vec3 sunV = directionalLights[0].direction;
          float side = sign(sunV.x) * smoothstep(0.0, 0.35, abs(sunV.x));
          float uu = clamp((vMapUv.x - 0.5) * 2.0, -1.0, 1.0) * sign(dFdx(vMapUv.x) + 1e-7);
          float dark = smoothstep(-0.1, 0.95, -uu * side);
          outgoingLight *= mix(uCharShade, 1.04, sunVis) * mix(vec3(1.0), uSideTint, dark * 0.22) * (1.0 - 0.14 * dark);
          outgoingLight *= mix(0.94, 1.04, smoothstep(0.0, 0.85, vMapUv.y));
        }
        #endif
        `,
      );
  };
  m.customProgramCacheKey = () => "imgCutoutShade_v1";
  return m;
}

type CutoutSlot = {
  root: THREE.Group;
  mesh: THREE.Mesh;
  mat: THREE.MeshLambertMaterial;
  dmat: THREE.MeshDepthMaterial;
  frame: THREE.Mesh;
  shadow: THREE.Mesh;
  tex: THREE.Texture | null;
};

export class ImageWorld {
  root = new THREE.Group();
  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private sky: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private stars: THREE.Points;
  private fog = new THREE.Fog("#4a2078", 25, 220);

  private stage = new THREE.Group();
  private stageTopMats: THREE.MeshLambertMaterial[];
  private accentMat: THREE.MeshBasicMaterial;
  private propGroup = new THREE.Group();

  private backdrop: THREE.Mesh;
  private backdropMat: THREE.MeshBasicMaterial;
  private backdropTex: THREE.Texture | null = null;
  private backdropAspect = 1;

  private cutouts: CutoutSlot[] = [];
  private fgMeshes: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; tex: THREE.Texture | null }[] = [];

  private lampHalo: THREE.Sprite;
  private particles: THREE.Points;
  private particleMat: THREE.PointsMaterial;

  private hostMesh: THREE.Mesh | null = null;
  private hostMat: THREE.MeshLambertMaterial | null = null;
  private hostDmat: THREE.MeshDepthMaterial | null = null;
  private hostShadow: THREE.Mesh | null = null;
  private hostCanvas: HTMLCanvasElement | null = null;
  private hostTex: THREE.CanvasTexture | null = null;
  private hostLastKey = "";

  private ownedTextures: THREE.Texture[] = [];
  private ownedMaterials: THREE.Material[] = [];
  private ownedGeometries: THREE.BufferGeometry[] = [];

  private tmpDir = new THREE.Vector3();

  /** Sinkronkan referensi data terbaru tanpa membangun ulang geometri/tekstur GPU. */
  sync(project: Project, meta: UploadedImage[], loaded: LoadedImageMap) {
    this.project = project;
    this.meta = meta;
    this.loaded = loaded;
  }

  constructor(
    private project: Project,
    private meta: UploadedImage[],
    private loaded: LoadedImageMap,
  ) {
    const R = this.root;
    const L0 = LIGHTS[project.defaultLight ?? "golden"];

    // ---- Lights ----
    this.hemi = new THREE.HemisphereLight(L0.sky, L0.ground, L0.hemiI);
    this.sun = new THREE.DirectionalLight(L0.sunCol, L0.sunI);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 60;
    this.sun.shadow.bias = -0.0003;
    this.sun.shadow.normalBias = 0.02;
    R.add(this.hemi, this.sun, this.sun.target);

    // ---- Painted 5-stop Sky Dome ----
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        c0: { value: new THREE.Color() },
        c1: { value: new THREE.Color() },
        c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() },
        c4: { value: new THREE.Color() },
        e: { value: new THREE.Vector4(0.05, 0.2, 0.4, 0.8) },
      },
      vertexShader:
        "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2, c3, c4; uniform vec4 e; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y, -1.0, 1.0));
          vec3 c = mix(c0, c1, smoothstep(-0.15, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el));
          c = mix(c, c3, smoothstep(e.y, e.z, el));
          c = mix(c, c4, smoothstep(e.z, e.w, el));
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.ownedMaterials.push(this.skyMat);
    const skyGeo = new THREE.SphereGeometry(300, 32, 16);
    this.ownedGeometries.push(skyGeo);
    this.sky = new THREE.Mesh(skyGeo, this.skyMat);
    this.sky.renderOrder = -2;
    this.sky.frustumCulled = false;
    this.sky.layers.set(NOINK);
    R.add(this.sky);

    // ---- Stars ----
    const sr = rng(42);
    const starPos = new Float32Array(180 * 3);
    for (let i = 0; i < 180; i++) {
      const th = (sr() - 0.5) * Math.PI * 1.4;
      const ph = Math.acos(2 * sr() - 1) * 0.6 + 0.12;
      starPos[i * 3] = 240 * Math.sin(ph) * Math.sin(th);
      starPos[i * 3 + 1] = 240 * Math.cos(ph);
      starPos[i * 3 + 2] = -240 * Math.sin(ph) * Math.cos(th);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: new THREE.Color(2.2, 2.1, 2.5),
      size: 0.9,
      sizeAttenuation: true,
      fog: false,
      depthWrite: false,
    });
    this.ownedGeometries.push(starGeo);
    this.ownedMaterials.push(starMat);
    this.stars = new THREE.Points(starGeo, starMat);
    this.stars.frustumCulled = false;
    this.stars.layers.set(NOINK);
    R.add(this.stars);

    // ---- 3D Diorama Stage (layer 0 -> two-tone + InkPass) ----
    const stoneTex = rep(stoneHD("projStone", ["#d8cbb6", "#c9bba5", "#e2d6c4", "#bfb097"], "#9e8f7c"), 3, 3);
    const woodTex = rep(planksHD(), 2.5, 2.5);
    const cobbleTex = rep(cobbleHD(), 3, 3);
    const grassTex = rep(grassHD(), 3, 3);
    this.stageTopMats = [
      twoTone(new THREE.MeshLambertMaterial({ map: woodTex })), // golden
      twoTone(new THREE.MeshLambertMaterial({ map: stoneTex })), // day
      twoTone(new THREE.MeshLambertMaterial({ map: cobbleTex })), // night
      twoTone(new THREE.MeshLambertMaterial({ map: grassTex })), // space
    ];
    this.ownedMaterials.push(...this.stageTopMats);

    const platGeo = new THREE.CylinderGeometry(3.5, 3.75, 0.42, 56, 1);
    this.ownedGeometries.push(platGeo);
    const plat = new THREE.Mesh(platGeo, this.stageTopMats[0]);
    plat.position.set(0, -0.21, -0.6);
    plat.receiveShadow = true;
    plat.castShadow = true;
    this.stage.add(plat);
    (plat as THREE.Mesh & { userData: { isPlatform?: boolean } }).userData.isPlatform = true;

    this.accentMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.1, 0.5), fog: false });
    this.ownedMaterials.push(this.accentMat);
    const ringGeo = new THREE.TorusGeometry(3.52, 0.045, 8, 72);
    this.ownedGeometries.push(ringGeo);
    const ring = new THREE.Mesh(ringGeo, this.accentMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, -0.03, -0.6);
    this.stage.add(ring);

    // 3D stage base pedestal (memberi grounding fisik diorama melayang)
    const pedMat = twoTone(new THREE.MeshLambertMaterial({ color: "#6d5a70" }));
    this.ownedMaterials.push(pedMat);
    const pedGeo = new THREE.CylinderGeometry(2.6, 1.4, 1.8, 40, 1);
    this.ownedGeometries.push(pedGeo);
    const ped = new THREE.Mesh(pedGeo, pedMat);
    ped.position.set(0, -1.3, -0.6);
    this.stage.add(ped);

    // Foreground 3D framing props: batu kristal / pilar komik di kiri-kanan depan (parallax nyata)
    const propMatA = twoTone(new THREE.MeshLambertMaterial({ color: "#8a7694" }));
    const propMatB = twoTone(new THREE.MeshLambertMaterial({ color: "#b89368" }));
    this.ownedMaterials.push(propMatA, propMatB);
    const rockGeo = new THREE.DodecahedronGeometry(0.42, 0);
    const pillarGeo = new THREE.CylinderGeometry(0.22, 0.3, 1.5, 8);
    const cubeGeo = new THREE.BoxGeometry(0.45, 0.45, 0.45);
    this.ownedGeometries.push(rockGeo, pillarGeo, cubeGeo);
    const propDefs: [THREE.BufferGeometry, THREE.Material, number, number, number, number][] = [
      [rockGeo, propMatA, -2.15, 0.18, 1.35, 1.15],
      [cubeGeo, propMatB, -1.72, 0.16, 1.7, 0.7],
      [rockGeo, propMatA, 2.2, 0.14, 1.25, 0.95],
      [pillarGeo, propMatB, 2.55, 0.55, 0.4, 0.85],
      [pillarGeo, propMatA, -2.65, 0.65, -0.2, 0.95],
    ];
    for (const [geo, mat, x, y, z, s] of propDefs) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.scale.setScalar(s);
      m.rotation.set(0.15 * x, x * 0.7, 0.08 * z);
      m.castShadow = true;
      m.receiveShadow = true;
      this.propGroup.add(m);
    }
    this.stage.add(this.propGroup);
    R.add(this.stage);

    // ---- Motivated Light Prop (tiang lampu / neon beacon) ----
    const poleMat = twoTone(new THREE.MeshLambertMaterial({ color: "#3c3546" }));
    this.ownedMaterials.push(poleMat);
    const poleGeo = new THREE.CylinderGeometry(0.045, 0.065, 2.3, 10);
    this.ownedGeometries.push(poleGeo);
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(1.95, 1.15, -1.3);
    pole.castShadow = true;
    this.stage.add(pole);
    const bulbGeo = new THREE.SphereGeometry(0.16, 16, 12);
    this.ownedGeometries.push(bulbGeo);
    const bulb = new THREE.Mesh(bulbGeo, this.accentMat);
    bulb.position.set(1.95, 2.32, -1.3);
    bulb.layers.set(NOINK);
    this.stage.add(bulb);

    const haloMat = new THREE.SpriteMaterial({
      map: discTex(),
      color: new THREE.Color(1.7, 1.15, 0.5),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    this.ownedMaterials.push(haloMat);
    this.lampHalo = new THREE.Sprite(haloMat);
    this.lampHalo.position.copy(bulb.position);
    this.lampHalo.scale.setScalar(1.6);
    this.lampHalo.layers.set(NOINK);
    this.stage.add(this.lampHalo);

    // ---- Backdrop full-frame image (NOINK, frustum-cover) ----
    this.backdropMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.06, 1.06, 1.06),
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
    });
    this.ownedMaterials.push(this.backdropMat);
    this.backdrop = new THREE.Mesh(UNIT_PLANE, this.backdropMat);
    this.backdrop.visible = false;
    this.backdrop.layers.set(NOINK);
    this.backdrop.renderOrder = -1;
    R.add(this.backdrop);

    // ---- 3 slots untuk subject / popup panel ----
    for (let i = 0; i < 3; i++) {
      const mat = imageCutoutShade(
        new THREE.MeshLambertMaterial({
          color: 0xffffff,
          alphaTest: 0.5,
          side: THREE.DoubleSide,
        }),
      );
      const dmat = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(UNIT_PLANE, mat);
      mesh.customDepthMaterial = dmat;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.layers.set(NOINK);
      mesh.onBeforeRender = (r) => {
        const rt = r.getRenderTarget();
        CARD_K.uPx.value = (rt ? rt.height : r.domElement.height) / 1920;
      };

      const frameMat = twoTone(new THREE.MeshLambertMaterial({ color: "#f6ead6" }));
      const frame = new THREE.Mesh(UNIT_BOX, frameMat);
      frame.castShadow = true;
      frame.receiveShadow = true;
      frame.visible = false;

      const blobMat = blobMaterial(contactTex("#6a5a70"));
      const shadow = new THREE.Mesh(UNIT_PLANE, blobMat);
      shadow.rotation.x = -Math.PI / 2;
      shadow.layers.set(NOINK);
      shadow.renderOrder = 0.5;

      const root = new THREE.Group();
      root.visible = false;
      root.add(frame, mesh);
      R.add(root, shadow);
      shadow.visible = false;
      this.ownedMaterials.push(mat, dmat, frameMat, blobMat);
      this.cutouts.push({ root, mesh, mat, dmat, frame, shadow, tex: null });
    }

    // ---- 2 slot foreground parallax cutout (dekat lensa) ----
    for (let i = 0; i < 2; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        alphaTest: 0.35,
        side: THREE.DoubleSide,
        fog: false,
      });
      const mesh = new THREE.Mesh(UNIT_PLANE, mat);
      mesh.visible = false;
      mesh.layers.set(NOINK);
      R.add(mesh);
      this.ownedMaterials.push(mat);
      this.fgMeshes.push({ mesh, mat, tex: null });
    }

    // ---- Floating dust / sparkle particles ----
    const pr = rng(77);
    const pCount = 70;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pPos[i * 3] = (pr() - 0.5) * 7;
      pPos[i * 3 + 1] = pr() * 4.2;
      pPos[i * 3 + 2] = (pr() - 0.5) * 5 - 0.5;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    this.particleMat = new THREE.PointsMaterial({
      map: discTex(),
      size: 0.09,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: new THREE.Color(1.8, 1.4, 0.8),
      fog: false,
    });
    this.ownedGeometries.push(pGeo);
    this.ownedMaterials.push(this.particleMat);
    this.particles = new THREE.Points(pGeo, this.particleMat);
    this.particles.frustumCulled = false;
    this.particles.layers.set(NOINK);
    R.add(this.particles);

    // ---- Optional 2.5D Comic Host ----
    if (project.hostCharacter && project.hostCharacter !== "none") {
      this.hostCanvas = document.createElement("canvas");
      this.hostCanvas.width = 900;
      this.hostCanvas.height = 1500;
      this.hostTex = new THREE.CanvasTexture(this.hostCanvas);
      this.hostTex.colorSpace = THREE.SRGBColorSpace;
      this.hostTex.anisotropy = 4;
      this.hostMat = cardShade(
        new THREE.MeshLambertMaterial({
          map: this.hostTex,
          alphaTest: 0.5,
          side: THREE.DoubleSide,
        }),
      );
      this.hostDmat = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        map: this.hostTex,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
      });
      this.hostMesh = new THREE.Mesh(HOST_GEO, this.hostMat);
      this.hostMesh.customDepthMaterial = this.hostDmat;
      this.hostMesh.castShadow = true;
      this.hostMesh.receiveShadow = true;
      this.hostMesh.layers.set(NOINK);
      this.hostMesh.onBeforeRender = (r) => {
        const rt = r.getRenderTarget();
        CARD_K.uPx.value = (rt ? rt.height : r.domElement.height) / 1920;
      };
      const hsMat = blobMaterial(contactTex("#655570"));
      this.hostShadow = new THREE.Mesh(UNIT_PLANE, hsMat);
      this.hostShadow.rotation.x = -Math.PI / 2;
      this.hostShadow.scale.set(0.95, 0.42, 1);
      this.hostShadow.layers.set(NOINK);
      R.add(this.hostMesh, this.hostShadow);
      this.ownedMaterials.push(this.hostMat, this.hostDmat, hsMat);
      this.ownedTextures.push(this.hostTex);
    }
  }

  private makeTex(img: HTMLImageElement): THREE.Texture {
    const t = new THREE.Texture(img);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.needsUpdate = true;
    this.ownedTextures.push(t);
    return t;
  }

  private applyLight(light: LightName, scene: THREE.Scene, focus: THREE.Vector3, cam: THREE.PerspectiveCamera) {
    const L = LIGHTS[light] ?? LIGHTS.golden;
    const K = LOOK[light] ?? LOOK.golden;

    this.hemi.color.set(L.sky);
    this.hemi.groundColor.set(L.ground);
    this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol);
    this.sun.intensity = L.sunI;

    // Matahari relatif terhadap arah pandang kamera agar arah bayangan konsisten
    const fwd = new THREE.Vector3().subVectors(focus, cam.position);
    fwd.y = 0;
    if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, -1);
    fwd.normalize();
    const az = THREE.MathUtils.degToRad(L.az);
    const el = THREE.MathUtils.degToRad(L.el);
    const hx = fwd.x * Math.cos(az) - fwd.z * Math.sin(az);
    const hz = fwd.z * Math.cos(az) + fwd.x * Math.sin(az);
    const sunDir = new THREE.Vector3(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).normalize();
    this.sun.position.copy(focus).addScaledVector(sunDir, 25);
    this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -7;
    sc.right = 7;
    sc.top = 7;
    sc.bottom = -7;
    sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias;
    this.sun.shadow.normalBias = L.normalBias;

    TONE.uLitCol.value.set(...L.lit);
    TONE.uShadeCol.value.set(...L.shade);
    TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert;
    TONE.uSideK.value = L.sideK;
    TONE.uTerm.value = L.term;
    TONE.uBounce.value.set(...K.bounce);
    TONE.uSat.value = K.sat;
    CHAR.uCharTint.value.set(...L.charTint);
    CHAR.uCharShade.value = L.charShade;
    CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad;
    CHAR.uSideTint.value.set(...L.sideTint);

    const su = this.skyMat.uniforms;
    K.sky.c.forEach((h, i) => untone(h, su[`c${i}`].value));
    const e = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(e[1], e[2], e[3], e[4]);
    this.sky.position.copy(cam.position);
    this.stars.position.copy(cam.position);
    this.stars.visible = light === "night" || light === "space";

    untone(L.fog, this.fog.color);
    this.fog.near = L.fogNear;
    this.fog.far = L.fogFar;
    scene.fog = this.fog;
    scene.background = null;

    const matIdx = { golden: 0, day: 1, night: 2, space: 3 }[light] ?? 0;
    this.stage.traverse((o) => {
      if ((o as THREE.Mesh).userData?.isPlatform) {
        (o as THREE.Mesh).material = this.stageTopMats[matIdx];
      }
    });

    const accent =
      light === "night"
        ? new THREE.Color(0.4, 1.6, 2.0)
        : light === "space"
          ? new THREE.Color(2.0, 0.45, 1.2)
          : light === "day"
            ? new THREE.Color(1.4, 1.3, 1.0)
            : new THREE.Color(1.8, 1.15, 0.45);
    this.accentMat.color.copy(accent);
    (this.lampHalo.material as THREE.SpriteMaterial).color.copy(accent);
    this.particleMat.color.copy(accent);
  }

  update(
    shot: SubShot,
    frame: number,
    cam: THREE.PerspectiveCamera,
    scene: THREE.Scene,
  ): THREE.Vector3 {
    const fps = this.project.fps || 30;
    const aspectRatio = cam.aspect;
    const portrait = this.project.aspect !== "landscape";
    const c = cameraForShot(shot, frame, this.project.aspect);
    cam.position.set(...c.pos);
    cam.up.set(0, 1, 0);
    cam.lookAt(...c.look);
    cam.rotateZ(c.roll);
    cam.fov = c.fov;
    cam.near = 0.15;
    cam.far = 900;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    cam.layers.enable(NOINK);

    const focus = new THREE.Vector3(0, 1.22, -0.3);
    this.applyLight(shot.light, scene, focus, cam);

    const span = Math.max(1, shot.b - shot.a);
    const u = clamp01((frame - shot.a) / span);
    const t = frame / fps;
    const stageMode = shot.stageMode;

    // Stage & foreground props visibility
    this.stage.visible = true;
    const stageScale = stageMode === "fullframe" ? 0.88 : 1;
    this.stage.scale.setScalar(stageScale);
    this.stage.position.y = stageMode === "fullframe" ? -0.28 : 0;

    let kickHop = 0;
    for (const kf of shot.kickFrames) {
      const d = frame - kf;
      if (d >= 0 && d < 14) kickHop = Math.max(kickHop, Math.sin((d / 14) * Math.PI) * 0.16);
    }

    const metaById = new Map(this.meta.map((m) => [m.id, m]));

    // ---- 1. Backdrop full-frame (frustum cover dinamis + slow Ken Burns) ----
    const bgMeta = shot.backgroundId ? metaById.get(shot.backgroundId) : undefined;
    const bgImg = bgMeta ? this.loaded.get(bgMeta.id) : undefined;
    if (bgMeta && bgImg && stageMode !== "popup") {
      if (this.backdrop.userData.imgId !== bgMeta.id) {
        if (this.backdropTex) this.backdropTex.dispose();
        this.backdropTex = this.makeTex(bgImg);
        this.backdropMat.map = this.backdropTex;
        this.backdropMat.needsUpdate = true;
        this.backdropAspect = (bgMeta.width || bgImg.width) / (bgMeta.height || bgImg.height) || 1;
        this.backdrop.userData.imgId = bgMeta.id;
      }
      const backZ = -4.3;
      // Proyeksikan titik pusat pandangan kamera ke bidang z = backZ agar backdrop
      // selalu menutup seluruh frustum (atas & bawah) pada semua sudut/roll kamera.
      cam.getWorldDirection(this.tmpDir);
      const tRay = (backZ - cam.position.z) / Math.min(-0.05, this.tmpDir.z);
      const cx = cam.position.x + this.tmpDir.x * tRay;
      const cy = cam.position.y + this.tmpDir.y * tRay;
      const dist = Math.max(1, Math.abs(tRay));
      const vFov = THREE.MathUtils.degToRad(cam.fov);
      const needH = 2 * dist * Math.tan(vFov / 2) * 1.28;
      const needW = needH * aspectRatio * 1.12;
      const userScale = Math.max(0.5, Math.min(2.5, bgMeta.scale || 1));
      const kb = (1 + 0.04 * smooth(u)) * userScale;
      const h = Math.max(needH, needW / this.backdropAspect) * kb;
      const w = h * this.backdropAspect;
      this.backdrop.scale.set(w, h, 1);
      const liftY = stageMode === "fullframe" ? -0.2 : 0;
      this.backdrop.position.set(
        cx + (bgMeta.offsetX || 0) * w * 0.16 + Math.sin(u * Math.PI) * 0.06,
        cy + liftY + (bgMeta.offsetY || 0) * h * 0.16,
        backZ,
      );
      this.backdrop.rotation.set(0, 0, 0);
      this.backdrop.visible = true;
    } else {
      this.backdrop.visible = false;
    }

    // ---- 2. Subject cutouts & Pop-up 3D panels ----
    const subjectList: UploadedImage[] = [];
    for (const id of shot.subjectIds) {
      const m = metaById.get(id);
      if (m) subjectList.push(m);
    }
    // Jika mode popup: tampilkan background sebagai panel pop-up 3D
    if (stageMode === "popup" && bgMeta) subjectList.unshift({ ...bgMeta, role: "subject" });
    // Jika tidak ada background & tidak ada subject tapi ada gambar di project: tampilkan fallback
    if (!bgMeta && subjectList.length === 0 && this.meta.length > 0) {
      subjectList.push(this.meta[shot.sceneIndex % this.meta.length]);
    }

    const floorY = this.stage.position.y + 0.01;
    this.cutouts.forEach((slot, i) => {
      const im = subjectList[i];
      const img = im ? this.loaded.get(im.id) : undefined;
      if (!im || !img) {
        slot.root.visible = false;
        slot.shadow.visible = false;
        return;
      }
      if (slot.root.userData.imgId !== im.id) {
        if (slot.tex) slot.tex.dispose();
        slot.tex = this.makeTex(img);
        slot.mat.map = slot.tex;
        slot.mat.needsUpdate = true;
        slot.dmat.map = slot.tex;
        slot.dmat.needsUpdate = true;
        slot.root.userData.imgId = im.id;
      }
      const isCutout = im.hasAlpha && stageMode !== "popup";
      const imgAspect = (im.width || img.width) / (im.height || img.height) || 1;
      const count = subjectList.length;
      const userScale = Math.max(0.4, Math.min(2.2, im.scale || 1));

      let h = (isCutout ? (portrait ? 2.25 : 1.75) : portrait ? 2.55 : 1.85) * userScale;
      let w = h * imgAspect;
      const maxW = (portrait ? 2.9 : 4.6) * (count > 1 ? 0.62 : 1);
      if (w > maxW) {
        h *= maxW / w;
        w = maxW;
      }

      const spread = count === 1 ? 0 : count === 2 ? (portrait ? 0.82 : 1.35) : (portrait ? 1.05 : 1.65);
      const x = (i - (count - 1) / 2) * spread + (im.offsetX || 0) * 0.8;
      const z = (stageMode === "popup" ? -0.35 : -0.2) - i * 0.25;
      const breathe = isCutout ? Math.sin(t * 2.6 + i * 1.7) * 0.018 : Math.sin(t * 1.4 + i) * 0.035;
      const hop = isCutout ? kickHop : kickHop * 0.35;
      const sway = isCutout ? Math.sin(t * 1.8 + i) * 0.025 : Math.sin(t * 0.9 + i) * 0.035;

      slot.root.visible = true;
      slot.root.position.set(x, floorY + hop + breathe + (im.offsetY || 0) * 0.9, z);
      slot.root.rotation.set(0, -x * 0.09 + Math.sin(u * Math.PI) * 0.04, sway);

      if (isCutout) {
        slot.frame.visible = false;
        slot.mat.alphaTest = 0.5;
        slot.mat.transparent = false;
        slot.mesh.position.set(0, h / 2, 0);
        slot.mesh.scale.set(w, h, 1);
        slot.mesh.castShadow = true;
        slot.dmat.alphaTest = 0.5;
      } else {
        // Panel Pop-up 3D tebal dengan bingkai ink-outlined
        slot.frame.visible = true;
        slot.frame.position.set(0, h / 2, -0.07);
        slot.frame.scale.set(w + 0.14, h + 0.14, 0.12);
        slot.mat.alphaTest = 0;
        slot.mesh.position.set(0, h / 2, 0.001);
        slot.mesh.scale.set(w, h, 1);
        slot.mesh.castShadow = false;
      }

      slot.shadow.visible = true;
      slot.shadow.position.set(x, floorY + 0.008, z + 0.05);
      slot.shadow.scale.set(Math.max(0.5, w * 1.05), Math.max(0.3, w * 0.32), 1);
      const sMat = slot.shadow.material as THREE.MeshBasicMaterial;
      const hexCol = new THREE.Color().setRGB(...LIGHTS[shot.light].blob);
      if (sMat.map !== contactTex(`#${hexCol.getHexString()}`)) {
        sMat.map = contactTex(`#${hexCol.getHexString()}`);
        sMat.needsUpdate = true;
      }
    });

    // ---- 3. Foreground parallax PNG ----
    this.fgMeshes.forEach((fg, i) => {
      const id = shot.foregroundIds[i];
      const im = id ? metaById.get(id) : undefined;
      const img = im ? this.loaded.get(im.id) : undefined;
      if (!im || !img) {
        fg.mesh.visible = false;
        return;
      }
      if (fg.mesh.userData.imgId !== im.id) {
        if (fg.tex) fg.tex.dispose();
        fg.tex = this.makeTex(img);
        fg.mat.map = fg.tex;
        fg.mat.needsUpdate = true;
        fg.mesh.userData.imgId = im.id;
      }
      const ar = (im.width || img.width) / (im.height || img.height) || 1;
      const h = (portrait ? 1.9 : 1.5) * (im.scale || 1);
      const w = h * ar;
      const sgn = i % 2 === 0 ? -1 : 1;
      fg.mesh.visible = true;
      fg.mesh.position.set(
        sgn * (portrait ? 1.25 : 2.2) + (im.offsetX || 0) * 0.8 + Math.sin(t * 0.9 + i) * 0.05,
        0.55 + h / 2 - 0.4 + (im.offsetY || 0) * 0.8 + Math.cos(t * 1.1 + i) * 0.04,
        2.05 + i * 0.2,
      );
      fg.mesh.scale.set(w, h, 1);
      fg.mesh.quaternion.copy(cam.quaternion);
    });

    // ---- 4. Particles drift ----
    this.particles.position.y = ((t * 0.12) % 1.2) - 0.3;
    this.particles.rotation.y = t * 0.03;

    // ---- 5. Comic Host 2.5D ----
    if (this.hostMesh && this.hostCanvas && this.hostTex && this.hostShadow) {
      const hostKeyName = (this.project.hostCharacter || "budi") as Exclude<HostCharacter, "none">;
      const outfit = HOST_OUTFITS[hostKeyName] ?? PAK_BUDI_OUTFIT;
      const local = frame - shot.a;
      const blinkCycle = (frame + shot.sceneIndex * 13) % 64;
      const blink = blinkCycle < 4;
      const wave = local < 28 && shot.subIndex === 0 ? Math.sin((local / 28) * Math.PI) : 0;
      const nearKick = shot.kickFrames.some((kf) => frame >= kf - 2 && frame < kf + 16);
      const expr: Expr = nearKick ? "laugh" : wave > 0 ? "grin" : local % 90 > 65 ? "smile" : "neutral";
      const prop: Prop =
        hostKeyName === "budi"
          ? "point_up"
          : hostKeyName === "kevin"
            ? "phone"
            : hostKeyName === "darma"
              ? "calc"
              : "mic";
      const breathStep = Math.round(Math.sin(t * 2.2) * 3) / 3;
      const key = `${hostKeyName}|${expr}|${blink ? 1 : 0}|${Math.round(wave * 4)}|${breathStep}|${prop}`;
      if (key !== this.hostLastKey) {
        const g = this.hostCanvas.getContext("2d")!;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, 900, 1500);
        g.setTransform(1.5, 0, 0, 1.5, 0, 0);
        bodyFront(new Pen(g), outfit, {
          mode: "stand",
          phase: (t * 0.35) % 1,
          expr,
          blink,
          wave,
          prop: wave > 0.2 ? null : prop,
          seed: 3 + shot.sceneIndex,
          facing: shot.sceneIndex % 2 === 0 ? 1 : -1,
        });
        this.hostTex.needsUpdate = true;
        this.hostLastKey = key;
      }
      const sgn = shot.sceneIndex % 2 === 0 ? -1 : 1;
      const hx = sgn * (portrait ? 1.12 : 2.15) * (subjectList.length > 0 ? 1.15 : 0.65);
      const hScale = portrait ? 0.66 : 0.62;
      this.hostMesh.position.set(hx, floorY + kickHop * 0.6, 0.85);
      this.hostMesh.scale.set(hScale, hScale, hScale);
      this.hostMesh.rotation.set(0, -sgn * 0.22, 0);
      this.hostShadow.position.set(hx, floorY + 0.006, 0.85);
      this.hostShadow.scale.set(0.85 * hScale, 0.36 * hScale, 1);
    }

    return focus;
  }

  dispose() {
    for (const t of this.ownedTextures) t.dispose();
    for (const m of this.ownedMaterials) m.dispose();
    for (const g of this.ownedGeometries) g.dispose();
    if (this.backdropTex) this.backdropTex.dispose();
    for (const c of this.cutouts) c.tex?.dispose();
    for (const f of this.fgMeshes) f.tex?.dispose();
  }
}
