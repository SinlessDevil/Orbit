// The "Document" view of a world: the stars read top to bottom like a design
// document — title and introduction, a table of contents, then numbered
// sections with each star's text, images and files. Read-only: a heading
// opens its star in the panel, where it is edited (the document follows).
import { useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Paperclip } from "lucide-react";
import type { IdeaAttachment } from "../contracts";
import type { WorldsViewModel } from "../presentation/useWorlds";
import {
  worldDocument,
  type DocumentLink,
  type DocumentSection,
} from "../presentation/worldDocument";
import { RichTextView } from "../../../platform/editor/ui/RichTextView";
import { ImageLightbox } from "../../../platform/files/ui/ImageLightbox";
import { thumbnailUrl } from "../../../platform/files/presentation/media";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";
import { planetColors } from "./palette";

export function WorldDocument({ vm }: { vm: WorldsViewModel }) {
  const t = useTranslator(),
    page = useRef<HTMLDivElement>(null),
    [viewed, setViewed] = useState<IdeaAttachment | null>(null);
  const scopeId = vm.scope?.id || vm.space!.rootId;
  const doc = useMemo(
    () =>
      worldDocument(vm.allNodes, vm.data.attachments, scopeId, vm.data.links),
    [vm.allNodes, vm.data.attachments, scopeId, vm.data.links],
  );
  if (!doc) return null;
  const goTo = (id: string) =>
    page.current
      ?.querySelector(`[data-star="${id}"]`)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  const toc = doc.sections.filter((s) => s.depth <= 2);
  return (
    <div className="world-document" ref={page} data-testid="world-document">
      <article className="world-document-page">
        <header data-star={doc.title.node.id}>
          <h1>
            <button
              type="button"
              onClick={() => vm.actions.select(doc.title.node.id)}
            >
              {doc.title.node.title}
            </button>
          </h1>
          <Body section={doc.title} vm={vm} onView={setViewed} onGoTo={goTo} />
        </header>
        {toc.length > 0 && (
          <nav className="world-document-toc" aria-label={t("Содержание")}>
            <h2>{t("Содержание")}</h2>
            <ol>
              {toc.map((s) => (
                <li key={s.node.id} data-depth={s.depth}>
                  <button type="button" onClick={() => goTo(s.node.id)}>
                    <span>{s.number}</span>
                    {s.node.title}
                  </button>
                </li>
              ))}
            </ol>
          </nav>
        )}
        {doc.sections.map((s) => (
          <section
            key={s.node.id}
            data-star={s.node.id}
            data-depth={Math.min(s.depth, 4)}
            className={vm.selected?.id === s.node.id ? "selected" : ""}
            style={
              {
                "--planet-color": planetColors[s.node.color],
              } as React.CSSProperties
            }
          >
            <Heading section={s} onOpen={() => vm.actions.select(s.node.id)} />
            <Body section={s} vm={vm} onView={setViewed} onGoTo={goTo} />
          </section>
        ))}
        {doc.sections.length === 0 && (
          <p className="world-document-empty">
            {t("У этой звезды пока нет веток.")}
          </p>
        )}
      </article>
      {viewed && (
        <ImageLightbox
          hash={viewed.hash}
          name={viewed.name}
          onOpenExternal={() => void vm.actions.openAttachment(viewed.id)}
          onClose={() => setViewed(null)}
        />
      )}
    </div>
  );
}

function Heading({
  section,
  onOpen,
}: {
  section: DocumentSection;
  onOpen: () => void;
}) {
  const content = (
    <button type="button" onClick={onOpen}>
      <span className="world-document-number">{section.number}</span>
      {section.node.title}
    </button>
  );
  if (section.depth === 1) return <h2>{content}</h2>;
  if (section.depth === 2) return <h3>{content}</h3>;
  return <h4>{content}</h4>;
}

function Body({
  section,
  vm,
  onView,
  onGoTo,
}: {
  section: DocumentSection;
  vm: WorldsViewModel;
  onView: (a: IdeaAttachment) => void;
  onGoTo: (id: string) => void;
}) {
  const t = useTranslator();
  return (
    <>
      <RichTextView
        document={section.node.document}
        onOpenLink={vm.actions.openExternal}
      />
      {section.images.length > 0 && (
        <div
          className={
            "world-document-images" +
            (section.images.length === 1 ? " single" : "")
          }
        >
          {section.images.map((a) => {
            const src = thumbnailUrl(a.hash, a);
            return (
              <button
                type="button"
                key={a.id}
                aria-label={t("Посмотреть ") + a.name}
                title={a.name}
                onClick={() => onView(a)}
              >
                {src ? (
                  <img src={src} alt={a.name} loading="lazy" />
                ) : (
                  <span>{a.name}</span>
                )}
              </button>
            );
          })}
        </div>
      )}
      {section.files.length > 0 && (
        <ul className="world-document-files">
          {section.files.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                onClick={() => void vm.actions.openAttachment(a.id)}
              >
                <Paperclip size={13} />
                {a.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      {section.links.length > 0 && (
        <Links
          links={section.links}
          onOpen={(l) =>
            l.number === null ? vm.actions.select(l.node.id) : onGoTo(l.node.id)
          }
        />
      )}
    </>
  );
}

/** The star's extra links: what it points to, then what points to it. */
function Links({
  links,
  onOpen,
}: {
  links: DocumentLink[];
  onOpen: (link: DocumentLink) => void;
}) {
  const t = useTranslator();
  return (
    <div className="world-document-links">
      <h5>{t("Связи")}</h5>
      <ul>
        {links.map((l, i) => (
          <li key={i} data-direction={l.direction}>
            {l.direction === "out" ? (
              <ArrowRight size={13} aria-label={t("Ведёт к")} />
            ) : (
              <ArrowLeft size={13} aria-label={t("Ведёт сюда")} />
            )}
            {l.label && <em>{l.label}</em>}
            <button
              type="button"
              style={
                {
                  "--planet-color": planetColors[l.node.color],
                } as React.CSSProperties
              }
              onClick={() => onOpen(l)}
            >
              {l.number && (
                <span className="world-document-number">{l.number}</span>
              )}
              {l.node.title}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
