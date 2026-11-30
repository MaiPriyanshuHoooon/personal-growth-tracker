import { useEffect, useRef, useState } from "react";
import { Button } from "../components/Button";

type AlphaTabInstance = {
  tex: (text: string) => void;
  load: (data: ArrayBuffer) => void;
  destroy: () => void;
};

const FONT_DIRECTORY = "/alphatab/font/";

export const TabViewer = () => {
  const [opened, setOpened] = useState(false);
  const [text, setText] = useState("");
  const surface = useRef<HTMLElement>(null);
  const api = useRef<AlphaTabInstance | null>(null);

  useEffect(() => {
    if (!opened) return;
    let live = true;
    void import("@coderline/alphatab").then(({ AlphaTabApi }) => {
      if (!live || !surface.current) return;
      api.current = new AlphaTabApi(surface.current, {
        core: { fontDirectory: FONT_DIRECTORY, useWorkers: false },
        player: { enablePlayer: false },
      }) as unknown as AlphaTabInstance;
    });
    return () => {
      live = false;
      api.current?.destroy();
      api.current = null;
    };
  }, [opened]);

  const render = () => {
    if (text.trim() === "") return;
    api.current?.tex(text);
  };

  const chooseFile = async (file: File | undefined) => {
    if (!file) return;
    api.current?.load(await file.arrayBuffer());
  };

  if (!opened) {
    return (
      <Button onClick={() => setOpened(true)} className="btn-block">
        Open tab viewer
      </Button>
    );
  }

  return (
    <div className="stack-lg">
      <div className="field">
        <label htmlFor="tab-alphatex" className="field-label t-footnote">
          alphaTex
        </label>
        <textarea id="tab-alphatex" value={text} onChange={(event) => setText(event.target.value)} spellCheck={false} className="field-control tab-source" />
      </div>
      <Button onClick={render}>Render tab</Button>
      <div className="field">
        <label htmlFor="tab-file" className="field-label t-footnote">
          Guitar Pro file
        </label>
        <input id="tab-file" type="file" accept=".gp,.gp5,.gpx" onChange={(event) => void chooseFile(event.target.files?.[0])} className="field-control" />
      </div>
      <figure ref={surface} aria-label="Rendered tab" className="tab-surface" />
    </div>
  );
};
