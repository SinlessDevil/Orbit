// The preview in an item's card: a video with restart, pause, a timeline and
// speed, a GIF that restarts and pauses on its still frame, or a picture —
// over a dark, checkered or light background.
import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import type { ResourceMedia } from "../contracts";
import {
  useLanguage,
  useTranslator,
} from "../../../platform/localization/presentation/LanguageProvider";
import { secondsText } from "./ResourceTile";

type Stage = "dark" | "checker" | "light";
const SPEEDS = [0.5, 1, 2];
const STAGES: { value: Stage; label: string }[] = [
  { value: "dark", label: "Тёмный" },
  { value: "checker", label: "Шахматка" },
  { value: "light", label: "Светлый" },
];

export function ResourcePlayer({
  media,
  poster,
}: {
  media: ResourceMedia | null;
  poster: string | null;
}) {
  const t = useTranslator(),
    language = useLanguage();
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(true),
    [time, setTime] = useState(0),
    [length, setLength] = useState(0),
    [speed, setSpeed] = useState(1),
    [stage, setStage] = useState<Stage>("dark"),
    [round, setRound] = useState(0);
  useEffect(() => {
    setPlaying(true);
    setTime(0);
    setRound((r) => r + 1);
  }, [media?.url]);
  useEffect(() => {
    if (video.current) video.current.playbackRate = speed;
  }, [speed, media?.url]);

  const isVideo = media?.kind === "video";
  const canPause = isVideo || (media?.animated && poster !== null);
  const toggle = () => {
    if (isVideo && video.current) {
      if (video.current.paused) void video.current.play();
      else video.current.pause();
      return;
    }
    setPlaying((p) => !p);
  };
  const restart = () => {
    if (isVideo && video.current) {
      video.current.currentTime = 0;
      void video.current.play();
    } else {
      setPlaying(true);
      setRound((r) => r + 1);
    }
  };
  let picture = null;
  if (isVideo)
    picture = (
      <video
        ref={video}
        src={media.url}
        autoPlay
        muted
        loop
        playsInline
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onLoadedMetadata={(e) => setLength(e.currentTarget.duration || 0)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
      />
    );
  else if (media)
    picture = (
      <img
        key={round}
        src={playing || !poster ? media.url : poster}
        alt=""
        draggable={false}
      />
    );
  else if (poster) picture = <img src={poster} alt="" draggable={false} />;
  return (
    <div className="resource-stage">
      <div className={"resource-view is-" + stage}>
        {picture ?? (
          <span className="resource-no-preview">
            {t("Превью ещё не снято")}
          </span>
        )}
      </div>
      <div className="resource-controls">
        {media && (
          <button
            type="button"
            className="icon-button"
            aria-label={t("С начала")}
            title={t("С начала")}
            onClick={restart}
          >
            <RotateCcw size={14} />
          </button>
        )}
        {canPause && (
          <button
            type="button"
            className="icon-button"
            aria-label={playing ? t("Пауза") : t("Воспроизвести")}
            title={playing ? t("Пауза") : t("Воспроизвести")}
            onClick={toggle}
          >
            {playing ? <Pause size={14} /> : <Play size={14} />}
          </button>
        )}
        {isVideo && (
          <>
            <input
              className="resource-timeline"
              type="range"
              min={0}
              max={length || 1}
              step={0.01}
              value={Math.min(time, length || 1)}
              aria-label={t("Позиция")}
              onChange={(e) => {
                if (video.current)
                  video.current.currentTime = Number(e.target.value);
              }}
            />
            <span className="resource-time">
              {secondsText(time, language)} / {secondsText(length, language)}
            </span>
            <div
              className="resource-seg"
              role="group"
              aria-label={t("Скорость")}
            >
              {SPEEDS.map((s) => (
                <button
                  type="button"
                  key={s}
                  aria-pressed={speed === s}
                  onClick={() => setSpeed(s)}
                >
                  {s}×
                </button>
              ))}
            </div>
          </>
        )}
        <div className="resource-seg" role="group" aria-label={t("Фон")}>
          {STAGES.map((s) => (
            <button
              type="button"
              key={s.value}
              aria-pressed={stage === s.value}
              onClick={() => setStage(s.value)}
            >
              {t(s.label)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
