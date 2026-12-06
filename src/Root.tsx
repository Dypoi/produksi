import React from "react";
import { Composition, Folder } from "remotion";
import {
  DemoShort,
  DemoShortWithCaptions,
  DemoFrames,
} from "./videos/demo/Bridge";
import { DemoCaptionOverlay } from "./videos/demo/DemoCaptionOverlay";
import { DemoCaptionsOnly } from "./videos/demo/CaptionsOnly";
import { createDefaultProject } from "./project/defaults";
import { ProjectCaptions } from "./project/ProjectCaptions";
import { ProjectVideo, ProjectVideoProps } from "./project/ProjectVideo";
import { buildTimeline } from "./project/timeline";
import { Project } from "./project/types";

const sampleProject: Project = {
  ...createDefaultProject("sample", "Contoh Video 2D-in-3D", new Date().toISOString()),
  script:
    "Selamat datang di Studio Produksi 2D in 3D!\n\nTulis naskah, pilih suara, lalu upload gambar dari Google Flow.\n\nSistem otomatis merakit caption, narasi, dan efek suara sinematik.",
  scenes: [],
};

const defaultVideoProps: ProjectVideoProps = {
  project: sampleProject,
  withCaptions: true,
};

export const Root: React.FC = () => {
  return (
    <>
      <Folder name="Studio">
        <Composition
          id="ProjectVideo"
          component={ProjectVideo}
          fps={30}
          width={1080}
          height={1920}
          durationInFrames={300}
          defaultProps={defaultVideoProps}
          calculateMetadata={({ props }) => {
            const project = (props.project as Project | undefined) ?? sampleProject;
            const tl = buildTimeline(project);
            return {
              durationInFrames: tl.totalFrames,
              fps: tl.fps,
              width: tl.width,
              height: tl.height,
              props: { ...props, withCaptions: true },
            };
          }}
        />
        <Composition
          id="ProjectVideoClean"
          component={ProjectVideo}
          fps={30}
          width={1080}
          height={1920}
          durationInFrames={300}
          defaultProps={{ ...defaultVideoProps, withCaptions: false }}
          calculateMetadata={({ props }) => {
            const project = (props.project as Project | undefined) ?? sampleProject;
            const tl = buildTimeline(project);
            return {
              durationInFrames: tl.totalFrames,
              fps: tl.fps,
              width: tl.width,
              height: tl.height,
              props: { ...props, withCaptions: false },
            };
          }}
        />
        <Composition
          id="ProjectCaptionsAlpha"
          component={({ project = sampleProject }: Record<string, unknown> & { project?: Project }) => {
            const tl = buildTimeline(project);
            return (
              <ProjectCaptions
                chunks={tl.captionChunks}
                config={{ ...project.captions, enabled: true }}
                fps={tl.fps}
              />
            );
          }}
          fps={30}
          width={1080}
          height={1920}
          durationInFrames={300}
          defaultProps={{ project: sampleProject }}
          calculateMetadata={({ props }) => {
            const tl = buildTimeline((props.project as Project | undefined) ?? sampleProject);
            return {
              durationInFrames: tl.totalFrames,
              fps: tl.fps,
              width: tl.width,
              height: tl.height,
            };
          }}
        />
      </Folder>

      <Folder name="Demo">
        <Composition
          id="DemoShort"
          component={DemoShort}
          durationInFrames={DemoFrames}
          fps={30}
          width={1080}
          height={1920}
        />
        <Composition
          id="DemoShortWithCaptions"
          component={DemoShortWithCaptions}
          durationInFrames={DemoFrames}
          fps={30}
          width={1080}
          height={1920}
        />
        <Composition
          id="DemoCaptionOverlay"
          component={DemoCaptionOverlay}
          durationInFrames={DemoFrames}
          fps={30}
          width={1080}
          height={1920}
        />
        <Composition
          id="DemoCaptionGreenScreen"
          component={() => <DemoCaptionOverlay bg="#00FF00" />}
          durationInFrames={DemoFrames}
          fps={30}
          width={1080}
          height={1920}
        />
        <Composition
          id="DemoCaptions"
          component={DemoCaptionsOnly}
          durationInFrames={DemoFrames}
          fps={30}
          width={1080}
          height={1920}
        />
      </Folder>
    </>
  );
};
