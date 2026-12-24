import { Maximize, RotateCw, ScanLine, X } from "lucide-react";

import { Button } from "@/components/ui/button";

import { type CropWord, FULL, rotateQuad } from "./crop";
import { CropFrame } from "./crop-frame";
import { Tool } from "./crop-parts";
import { type Crop, type CropView, useCropEditor } from "./use-crop-editor";

export default function CropEditor(props: {
  original: File;
  words: CropWord[];
  initial: Crop | null;
  onCancel: () => void;
  onApply: (crop: Crop, view?: CropView) => void;
}) {
  const { onCancel } = props;
  const state = useCropEditor(props);
  const { turns, setQuad, src, busy, auto, rotate, apply } = state;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Crop the photo"
      className="pointer-events-auto fixed inset-0 z-70 flex flex-col bg-neutral-950 text-white"
    >
      <header className="pt-safe flex items-center gap-2 px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-tight">Crop the photo</p>
          <p className="truncate text-xs text-white/60">
            Drag the corners onto the bill's edges.
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="text-white hover:bg-white/10 hover:text-white"
          onClick={onCancel}
          aria-label="Close without cropping"
        >
          <X />
        </Button>
      </header>

      <CropFrame {...state} />

      <footer className="pb-safe">
        <div className="space-y-3 px-4 pt-1 pb-4">
          <div className="flex justify-center gap-2">
            <Tool
              onClick={() => auto && setQuad(rotateQuad(auto.quad, turns))}
              disabled={!auto}
              label="Auto"
            >
              <ScanLine />
            </Tool>
            <Tool onClick={() => setQuad(FULL)} label="Whole photo">
              <Maximize />
            </Tool>
            <Tool onClick={rotate} label="Rotate">
              <RotateCw />
            </Tool>
          </div>
          <div className="mx-auto flex max-w-md gap-2">
            <Button
              variant="outline"
              className="flex-1 border-white/20 bg-white/5 text-white hover:bg-white/10 hover:text-white"
              onClick={onCancel}
            >
              Cancel
            </Button>
            <Button className="flex-1" onClick={apply} disabled={!src || busy}>
              {busy ? "Cropping…" : "Done"}
            </Button>
          </div>
        </div>
      </footer>
    </div>
  );
}
