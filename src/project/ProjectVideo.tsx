import React, { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import {
  AbsoluteFill,
  Audio,
  cancelRender,
  continueRender,
  delayRender,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useFrame, useThree } from "@react-three/fiber";
import {
  BlendFunction,
  BloomEffect,
  Effect,
  EffectComposer as PostEffectComposer,
  EffectPass,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
} from "postprocessing";
import { InkPass, noInkFallback } from "../videos/demo/ink";
import { LensBlur } from "../videos/demo/lensblur";
import { GRADES, GRADE_STRENGTH, GradeEffect, gradeFor } from "../videos/demo/grade";
import { ImageWorld, LoadedImageMap } from "./ImageWorld";
import { ProjectCaptions } from "./ProjectCaptions";
import { buildTimeline, subShotLayersAt } from "./timeline";
import { createDefaultProject } from "./defaults";
import { Project, SubShot } from "./types";

export interface ProjectVideoProps {
  project?: Project;
  withCaptions?: boolean;
  preview?: boolean;
}

const fallbackProject = (): Project =>
  createDefaultProject("preview", "Project Video Baru", new Date().toISOString());

function useProjectImages(project: Project): LoadedImageMap | null {
  const [loaded, setLoaded] = useState<LoadedImageMap | null>(null);
  const key = project.images.map((im) => `${im.id}:${im.url}`).join("|");

  useEffect(() => {
    if (!project.images.length) {
      setLoaded(new Map());
      return;
    }
    const handle = delayRender(`Loading ${project.images.length} project images`);
    let alive = true;
    const map: LoadedImageMap = new Map();
    Promise.all(
      project.images.map(
        (im) =>
          new Promise<void>((resolve) => {
            const img = new Image();
            img.crossOrigin = "anonymous";
            img.onload = () => {
              map.set(im.id, img);
              resolve();
            };
            img.onerror = () => {
              console.warn(`Gagal memuat gambar: ${im.url}`);
              resolve();
            };
            img.src = staticFile(im.url);
          }),
      ),
    )
      .then(() => {
        if (alive) {
          setLoaded(map);
          continueRender(handle);
        }
      })
      .catch((err) => {
        cancelRender(err);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return loaded;
}

const makeBloom = () => {
  const b = new BloomEffect({
    blendFunction: BlendFunction.ADD,
    intensity: 0.45,
    luminanceThreshold: 1.0,
    luminanceSmoothing: 0.2,
    mipmapBlur: true,
    levels: 5,
    radius: 0.55,
  });
  const mip = b.mipmapBlurPass;
  const setSize = mip.setSize.bind(mip);
  mip.setSize = (w: number, h: number) =>
    setSize(Math.round((1920 * w) / Math.max(h, 1)), 1920);
  return b;
};

const fwd = new THREE.Vector3();
const glSize = new THREE.Vector2();

const SceneInner: React.FC<{
  shot: SubShot;
  project: Project;
  loaded: LoadedImageMap;
}> = ({ shot, project, loaded }) => {
  const f = useCurrentFrame();
  const { gl, camera, scene, size } = useThree();
  const world = useMemo(
    () => new ImageWorld(project, project.images, loaded),
    // Bangun ulang hanya bila struktur panggung/host/aspek berubah; sisanya disinkronkan tiap render
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [project.id, project.hostCharacter, project.defaultLight, project.aspect, loaded],
  );
  world.sync(project, project.images, loaded);
  const focus = useMemo(() => new THREE.Vector3(0, 1.2, -0.3), []);
  const on = project.post ?? { ink: true, dof: true, bloom: true, grade: true, gradeStrength: 0.35 };

  const fx = useMemo(
    () => ({
      ink: new InkPass(scene, camera as THREE.PerspectiveCamera),
      lens: new LensBlur({ maxCoC: 20, nearScale: 1.25 }),
      bloom: makeBloom(),
      tone: new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
      grade: new GradeEffect(GRADES.golden, GRADE_STRENGTH.golden),
    }),
    [camera, scene],
  );

  const composer = useMemo(() => {
    gl.toneMapping = THREE.NoToneMapping;
    const c = new PostEffectComposer(gl, {
      multisampling: 4,
      frameBufferType: THREE.HalfFloatType,
    });
    c.addPass(new RenderPass(scene, camera));
    if (on.ink) c.addPass(fx.ink);
    if (on.dof) c.addPass(new EffectPass(camera, fx.lens.pre));
    if (on.dof) c.addPass(new EffectPass(camera, fx.lens.main));
    const tail: Effect[] = [];
    if (on.bloom) tail.push(fx.bloom);
    tail.push(fx.tone);
    if (on.grade) tail.push(fx.grade);
    c.addPass(new EffectPass(camera, ...tail));
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, camera, fx, on.ink, on.dof, on.bloom, on.grade]);

  useEffect(
    () => () => {
      composer.dispose();
      fx.ink.dispose();
      world.dispose();
    },
    [composer, fx, world],
  );

  const syncFrame = (frame: number) => {
    const cam = camera as THREE.PerspectiveCamera;
    cam.aspect = size.width / Math.max(1, size.height);
    focus.copy(world.update(shot, frame, cam, scene));
    noInkFallback(world.root);
    cam.getWorldDirection(fwd);
    fx.lens.focus = Math.max(0.3, focus.clone().sub(cam.position).dot(fwd));
    fx.lens.cInf = on.dof ? shot.cInf : 0;
    gradeFor(fx.grade, shot.light);
    fx.grade.amount = on.grade ? (on.gradeStrength ?? 0.35) : 0;
  };

  syncFrame(f);

  useFrame((_, delta) => {
    syncFrame(f);
    gl.getSize(glSize);
    composer.setSize(glSize.width, glSize.height);
    gl.autoClear = true;
    composer.render(delta || 1 / 30);
  }, 1);

  return <primitive object={world.root} dispose={null} />;
};

const ShotCanvas: React.FC<{
  shot: SubShot;
  project: Project;
  loaded: LoadedImageMap;
  alpha: number;
  width: number;
  height: number;
}> = ({ shot, project, loaded, alpha, width, height }) => (
  <AbsoluteFill style={{ opacity: alpha }}>
    <ThreeCanvas
      width={width}
      height={height}
      shadows
      gl={{
        antialias: false,
        stencil: false,
        powerPreference: "high-performance",
        toneMappingExposure: 1.0,
        preserveDrawingBuffer: true,
      }}
      camera={{ fov: 36, near: 0.15, far: 900, aspect: width / height }}
    >
      <SceneInner shot={shot} project={project} loaded={loaded} />
    </ThreeCanvas>
  </AbsoluteFill>
);

const PlaceholderEmpty: React.FC<{ title: string; aspect: string }> = ({ title, aspect }) => (
  <AbsoluteFill
    style={{
      background:
        "radial-gradient(circle at 50% 35%, #3b2566 0%, #170e2e 65%, #0d081c 100%)",
      justifyContent: "center",
      alignItems: "center",
      padding: 80,
      textAlign: "center",
    }}
  >
    <div
      style={{
        border: "4px dashed rgba(255,255,255,0.25)",
        borderRadius: 32,
        padding: "48px 40px",
        color: "#ffffff",
        fontFamily: "'Poppins', 'Montserrat', sans-serif",
      }}
    >
      <div style={{ fontSize: 28, opacity: 0.7, fontWeight: 700, letterSpacing: 2 }}>
        {aspect === "landscape" ? "16:9 LANDSCAPE" : "9:16 PORTRAIT"} • 2D-IN-3D STUDIO
      </div>
      <div style={{ fontSize: 52, fontWeight: 900, marginTop: 16, lineHeight: 1.2 }}>
        {title}
      </div>
      <div style={{ fontSize: 26, opacity: 0.75, marginTop: 20 }}>
        Upload gambar hasil Google Flow di tab Gambar untuk mengisi panggung 3D
      </div>
    </div>
  </AbsoluteFill>
);

export const ProjectVideo: React.FC<ProjectVideoProps> = ({
  project: projectProp,
  withCaptions = true,
}) => {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const project = useMemo(() => projectProp ?? fallbackProject(), [projectProp]);
  const loaded = useProjectImages(project);
  const tl = useMemo(() => buildTimeline(project), [project]);

  const activeFlash = tl.flashFrames.find((fl) => f >= fl && f < fl + 4);
  const mixSrc = project.audio.mixUrl
    ? staticFile(project.audio.mixUrl)
    : project.voice.audioUrl
      ? staticFile(project.voice.audioUrl)
      : null;

  const layers = subShotLayersAt(tl, f);

  return (
    <AbsoluteFill style={{ backgroundColor: "#140b2e" }}>
      {loaded && project.images.length > 0 ? (
        layers.map((l) => (
          <ShotCanvas
            key={l.shot.id}
            shot={l.shot}
            project={project}
            loaded={loaded}
            alpha={l.alpha}
            width={width}
            height={height}
          />
        ))
      ) : loaded ? (
        <PlaceholderEmpty title={project.title} aspect={project.aspect} />
      ) : null}

      {withCaptions && project.captions.enabled && (
        <AbsoluteFill
          style={{
            background:
              "linear-gradient(to top, rgba(8,5,18,0.38) 0%, rgba(8,5,18,0.12) 16%, rgba(8,5,18,0) 30%)",
            pointerEvents: "none",
          }}
        />
      )}

      {activeFlash !== undefined && (
        <AbsoluteFill
          style={{
            backgroundColor: "#ffffff",
            opacity: [1, 0.75, 0.45, 0.2][f - activeFlash],
            zIndex: 500,
          }}
        />
      )}

      {mixSrc ? <Audio src={mixSrc} /> : null}

      {withCaptions && (
        <ProjectCaptions
          chunks={tl.captionChunks}
          config={project.captions}
          fps={tl.fps}
        />
      )}
    </AbsoluteFill>
  );
};
