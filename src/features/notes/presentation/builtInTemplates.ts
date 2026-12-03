// Built-in note templates. Their text is written in the interface language
// when a note is created; after that it is the user's own text and is never
// translated again.
type Translate = (key: string) => string;
type Block = Record<string, unknown>;

const text = (value: string) => [{ type: "text", text: value }];
const heading = (value: string): Block => ({
  type: "heading",
  attrs: { level: 2 },
  content: text(value),
});
const paragraph = (value = ""): Block =>
  value ? { type: "paragraph", content: text(value) } : { type: "paragraph" };
const checklist = (items: string[]): Block => ({
  type: "taskList",
  content: items.map((item) => ({
    type: "taskItem",
    attrs: { checked: false },
    content: [paragraph(item)],
  })),
});
const doc = (...content: Block[]) => JSON.stringify({ type: "doc", content });

export interface BuiltInTemplate {
  key: string;
  /** Russian name (translation key). */
  name: string;
  /** Russian one-line description (translation key). */
  hint: string;
  build: (t: Translate) => { title: string; document: string };
}

export const BUILT_IN_TEMPLATES: BuiltInTemplate[] = [
  {
    key: "checklist",
    name: "Чек-лист",
    hint: "Список дел с галочками",
    build: (t) => ({
      title: t("Чек-лист"),
      document: doc(checklist(["", "", ""])),
    }),
  },
  {
    key: "plan",
    name: "План с прогрессом",
    hint: "Цель и шаги; прогресс виден на карточке",
    build: (t) => ({
      title: t("План"),
      document: doc(
        heading(t("Цель")),
        paragraph(),
        heading(t("Шаги")),
        checklist([t("Шаг 1"), t("Шаг 2"), t("Шаг 3")]),
      ),
    }),
  },
  {
    key: "mechanic",
    name: "Идея механики",
    hint: "Суть, как играется, риски и проверка",
    build: (t) => ({
      title: t("Идея механики"),
      document: doc(
        heading(t("Суть")),
        paragraph(),
        heading(t("Как играется")),
        paragraph(),
        heading(t("Почему интересно")),
        paragraph(),
        heading(t("Риски")),
        paragraph(),
        heading(t("Проверка")),
        checklist([t("Прототип"), t("Тест с игроками")]),
      ),
    }),
  },
  {
    key: "retro",
    name: "Ретро",
    hint: "Что получилось, что улучшить, следующие шаги",
    build: (t) => ({
      title: t("Ретро"),
      document: doc(
        heading(t("Что получилось")),
        paragraph(),
        heading(t("Что улучшить")),
        paragraph(),
        heading(t("Следующие шаги")),
        checklist([""]),
      ),
    }),
  },
  {
    key: "trip",
    name: "Поездка",
    hint: "Даты, жильё и что взять с собой",
    build: (t) => ({
      title: t("Поездка"),
      document: doc(
        heading(t("Даты и билеты")),
        paragraph(),
        heading(t("Жильё")),
        paragraph(),
        heading(t("Взять с собой")),
        checklist([t("Паспорт"), t("Зарядка"), t("Аптечка")]),
      ),
    }),
  },
];
