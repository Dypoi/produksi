import type { StudioProject } from "../../api";

export interface StepProps {
  project: StudioProject;
  onPatch: (patch: Partial<StudioProject>) => void;
  flushSave: () => Promise<StudioProject>;
  setProject: (p: StudioProject) => void;
  onSeekScene: (idx: number) => void;
}
