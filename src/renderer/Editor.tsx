import { useT } from "./i18n";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  Bold,
  Italic,
  Strikethrough,
  List,
  ListOrdered,
  Code,
  Link,
  Undo2,
  Redo2,
  Heading2,
} from "lucide-react";
import { useWorkspace } from "./context";
export function DescriptionEditor({
  cardId,
  content,
}: {
  cardId: string;
  content: string;
}) {
  const translateText = useT();
  const { data, act, ask } = useWorkspace();
  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({
          heading: { levels: [2, 3] },
          link: {
            openOnClick: false,
            autolink: true,
            defaultProtocol: "https",
            protocols: ["https", "http", "mailto"],
          },
        }),
      ],
      content: JSON.parse(content),
      shouldRerenderOnTransaction: true,
      editorProps: {
        attributes: {
          "aria-label": translateText("Описание задачи"),
          "data-placeholder": translateText(
            "Добавьте описание, мысли или план\u2026",
          ),
        },
        handleClickOn: (_view, _pos, node, _nodePos, event) => {
          const target = (event.target as HTMLElement).closest("a");
          if (target && event.ctrlKey) {
            event.preventDefault();
            void window.workspace.openExternal(target.href);
            return true;
          }
          return false;
        },
      },
      onUpdate: ({ editor }) => {
        void act("card.update", {
          id: cardId,
          description: JSON.stringify(editor.getJSON()),
        });
      },
    },
    [cardId, data.settings.language],
  );
  if (!editor) return null;
  const actions = [
    {
      icon: Bold,
      label: translateText("Жирный"),
      active: editor.isActive("bold"),
      run: () => editor.chain().focus().toggleBold().run(),
    },
    {
      icon: Italic,
      label: translateText("Курсив"),
      active: editor.isActive("italic"),
      run: () => editor.chain().focus().toggleItalic().run(),
    },
    {
      icon: Strikethrough,
      label: translateText("Зачёркнутый"),
      active: editor.isActive("strike"),
      run: () => editor.chain().focus().toggleStrike().run(),
    },
    {
      icon: Heading2,
      label: translateText("Заголовок"),
      active: editor.isActive("heading"),
      run: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
    },
    {
      icon: List,
      label: translateText("Маркированный список"),
      active: editor.isActive("bulletList"),
      run: () => editor.chain().focus().toggleBulletList().run(),
    },
    {
      icon: ListOrdered,
      label: translateText("Нумерованный список"),
      active: editor.isActive("orderedList"),
      run: () => editor.chain().focus().toggleOrderedList().run(),
    },
    {
      icon: Code,
      label: translateText("Блок кода"),
      active: editor.isActive("codeBlock"),
      run: () => editor.chain().focus().toggleCodeBlock().run(),
    },
  ];
  return (
    <div className="rich-editor">
      <div
        className="editor-toolbar"
        aria-label={translateText("Форматирование")}
      >
        {actions.map((a) => (
          <button
            type="button"
            className={"icon-button " + (a.active ? "active" : "")}
            key={a.label}
            aria-label={a.label}
            aria-pressed={a.active}
            title={a.label}
            onClick={a.run}
          >
            <a.icon size={16} />
          </button>
        ))}
        <span className="toolbar-divider" />
        <button
          type="button"
          className="icon-button"
          aria-label={translateText("Добавить ссылку")}
          title={translateText("Добавить ссылку")}
          onClick={async () => {
            const url = await ask({
              title: translateText("Ссылка"),
              label: translateText("Адрес"),
              initial: editor.getAttributes("link").href || "https://",
            });
            if (url === null) return;
            if (!url) {
              editor.chain().focus().unsetLink().run();
              return;
            }
            if (!/^(https?:\/\/|mailto:)/i.test(url)) return;
            const chain = editor.chain().focus();
            if (editor.state.selection.empty)
              chain
                .insertContent({
                  type: "text",
                  text: url,
                  marks: [{ type: "link", attrs: { href: url } }],
                })
                .run();
            else chain.extendMarkRange("link").setLink({ href: url }).run();
          }}
        >
          <Link size={16} />
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label={translateText("Отменить изменение текста")}
          title={translateText("Отменить")}
          onClick={() => editor.chain().focus().undo().run()}
          disabled={!editor.can().undo()}
        >
          <Undo2 size={16} />
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label={translateText("Повторить изменение текста")}
          title={translateText("Повторить действие")}
          onClick={() => editor.chain().focus().redo().run()}
          disabled={!editor.can().redo()}
        >
          <Redo2 size={16} />
        </button>
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
