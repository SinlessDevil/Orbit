// English for Resources (the library of catalogs, its grid, an item's card,
// the instruction and the service errors). Keys are the Russian phrases used
// in t("…"); keep both together.
export const resourcesEnglish: Record<string, string> = {
  Ресурсы: "Resources",
  БИБЛИОТЕКА: "LIBRARY",
  "Каталоги ресурсов": "Resource catalogs",
  "Новый каталог": "New catalog",
  "Папка библиотеки": "Library folder",
  "Библиотека пуста": "The library is empty",
  "Каталог — это папка в data/library (FX, Модели, Звуки). В нём ресурсы: подпапки с manifest.json, превью и файлами. Создайте каталог здесь или положите готовую папку.":
    "A catalog is a folder in data/library (FX, Models, Sounds). Its resources are subfolders with a manifest.json, previews and files. Create a catalog here or put a ready folder there.",
  "Каталог — это папка в data/library: FX, Модели, Звуки. Ресурсы в нём — подпапки с manifest.json.":
    "A catalog is a folder in data/library: FX, Models, Sounds. Its resources are subfolders with a manifest.json.",
  "Открываем библиотеку…": "Opening the library…",
  "Ресурсов: {0} · общих файлов: {1}": "Resources: {0} · shared files: {1}",
  "Показать в папке": "Show in folder",
  "Не прочитано папок: {0}": "Folders not read: {0}",
  "Общие файлы": "Shared files",
  Инструкция: "Instruction",
  "Поиск ресурсов": "Search resources",
  "Поиск: огонь, искры, взрыв…": "Search: fire, sparks, explosion…",
  Фильтр: "Filter",
  Все: "All",
  Луп: "Loop",
  Разовые: "One-shot",
  "Для UI": "For UI",
  Пак: "Pack",
  "Все паки": "All packs",
  "Без пака": "No pack",
  "Когда проигрывать превью": "When previews play",
  "При наведении": "On hover",
  Всегда: "Always",
  "Размер плиток": "Tile size",
  "Ничего не найдено.": "Nothing found.",
  "В каталоге пока нет ресурсов. Ресурс — это подпапка с manifest.json, превью и файлами; их раскладывает лаборатория.":
    "The catalog has no resources yet. A resource is a subfolder with a manifest.json, previews and files; the lab lays them out.",
  "Нет превью": "No preview",
  луп: "loop",
  скрипт: "script",
  "{0} вар.": "{0} var.",
  "Превью ещё не снято": "No preview recorded yet",
  "С начала": "Restart",
  Пауза: "Pause",
  Воспроизвести: "Play",
  Позиция: "Position",
  Скорость: "Speed",
  Фон: "Background",
  Тёмный: "Dark",
  Шахматка: "Checker",
  Светлый: "Light",
  Закрыть: "Close",
  Варианты: "Variants",
  "Двигается скриптом: на превью стоит на месте, в игре летит. Скрипт переносится вместе с эффектом.":
    "Moved by a script: it stands still in the preview and flies in the game. The script is copied with the effect.",
  Пайплайн: "Pipeline",
  Длительность: "Duration",
  Повтор: "Repeat",
  Разовый: "One-shot",
  Источник: "Source",
  Файлов: "Files",
  "{0} · {1} общих": "{0} · {1} shared",
  "Да (Canvas)": "Yes (Canvas)",
  Нет: "No",
  Теги: "Tags",
  тег: "tag",
  "Новый тег": "New tag",
  "Убрать тег {0}": "Remove tag {0}",
  Состав: "Contents",
  Префаб: "Prefab",
  Материал: "Material",
  Текстура: "Texture",
  Меш: "Mesh",
  Шейдер: "Shader",
  Скрипт: "Script",
  Файл: "File",
  общий: "shared",
  "Манифест не перечисляет файлы": "The manifest lists no files",
  "Например: подходит для удара по боссу":
    "For example: fits a hit on the boss",
  "Папка: {0}": "Folder: {0}",
  "Скопировать запрос агенту": "Copy request for the agent",
  "В папке": "In folder",
  "Запрос для агента скопирован": "Request for the agent copied",
  "Положи ресурс «{name}» из библиотеки Orbit в мой Unity-проект. Всё нужное перечислено ниже: диск искать не надо.":
    "Put the resource “{name}” from the Orbit library into my Unity project. Everything needed is listed below: no need to search the disk.",
  "Папка эффектов: Assets/FX/. Если в проекте эффекты уже лежат в другой папке, используй её.":
    "Effects folder: Assets/FX/. If the project already keeps effects in another folder, use that one.",
  "1. Скопируй содержимое папки {from} вместе с .meta в <папка эффектов>/{name}/, сохраняя вложенные папки. Не копируй manifest.json, preview.*, poster.* и папку variants/.":
    "1. Copy the content of {from} with its .meta files into <effects folder>/{name}/, keeping subfolders. Do not copy manifest.json, preview.*, poster.* or the variants/ folder.",
  "2. Из {from} скопируй вместе с .meta только эти файлы, в <папка эффектов>/_Shared/ с тем же путём. Остальное в этой папке не трогай: это файлы других ресурсов.":
    "2. From {from} copy only these files with their .meta into <effects folder>/_Shared/ at the same path. Leave the rest of that folder alone: it belongs to other resources.",
  "{n}. Перед копированием каждого файла поищи его GUID (из .meta) в .meta-файлах под Assets/ проекта. Нашёлся — файл уже есть, пропусти его. Файлы проекта не перезаписывай: если путь занят файлом с другим GUID, пропусти и сообщи.":
    "{n}. Before copying each file, look for its GUID (from its .meta) in the .meta files under the project's Assets/. Found: the file is already there, skip it. Never overwrite project files: if the path holds a file with another GUID, skip it and tell me.",
  "Пайплайн ресурса: {0}. Если проект на другом (URP, Built-in, HDRP по Packages/manifest.json), сначала скажи мне.":
    "Resource pipeline: {0}. If the project uses another one (URP, Built-in, HDRP per Packages/manifest.json), tell me first.",
  "Есть скрипты: если в проекте уже есть класс с таким именем, не копируй его, а сообщи. После копирования проверь, что проект компилируется.":
    "It has scripts: if the project already has a class with the same name, don't copy it, tell me. After copying, check that the project compiles.",
  "Префаб для сцены: <папка эффектов>/{name}/{prefab}.":
    "Prefab for the scene: <effects folder>/{name}/{prefab}.",
  "Варианты (другие префабы в той же папке): {0}.":
    "Variants (other prefabs in the same folder): {0}.",
  "Заметка ресурса: {0}": "Resource note: {0}",
  "Особые случаи — в инструкции каталога: {0}":
    "Special cases are in the catalog's instruction: {0}",
  "В отчёте: куда положил, сколько файлов скопировано и пропущено (какие общие уже были), пайплайн и компиляция.":
    "In the report: where it went, how many files were copied and skipped (which shared ones were already there), the pipeline and compilation.",
  "встроенные, копировать нечего": "built in, nothing to copy",
  "файлами ресурса, копируются вместе с ним":
    "files of the resource, copied with it",
  "из пакета, в проекте должен быть этот пакет":
    "from a package, the project needs that package",
  "отсутствуют, такие материалы будут розовыми":
    "missing, those materials will be pink",
  "Шейдеры: {0}. Открывать .mat не нужно.":
    "Shaders: {0}. No need to open the .mat files.",
  "Общие файлы лежат один раз в папке _Shared каталога. Ресурс ссылается на них по GUID; при переносе в проект нужные ему файлы кладутся в _Shared папки эффектов (по умолчанию Assets/FX/_Shared), если их там ещё нет.":
    "Shared files are kept once in the catalog's _Shared folder. A resource refers to them by GUID; when it is put into a project, the ones it needs go to _Shared in the effects folder (Assets/FX/_Shared by default) unless they are already there.",
  "Общих файлов нет.": "No shared files.",
  Используют: "Used by",
  Размер: "Size",
  "Загрузка…": "Loading…",
  "Инструкция каталога (Markdown)": "Catalog instruction (Markdown)",
  Изменить: "Edit",
  "Инструкции пока нет. Напишите, как переносить ресурсы этого каталога в проект — её прочитает и агент.":
    "No instruction yet. Write how to put this catalog's resources into a project — the agent reads it too.",
  "Файл {0} в папке каталога.": "The file {0} in the catalog folder.",
  "Библиотека ресурсов": "Resource library",
  "Папки каталогов в data/library; не входят в резервные копии":
    "Catalog folders in data/library; not part of backups",
  "Каталог не найден.": "Catalog not found.",
  "Ресурс не найден.": "Resource not found.",
  "Недопустимое имя каталога.": "Invalid catalog name.",
  "Каталог с таким именем уже есть.":
    "A catalog with this name already exists.",
  "Недопустимый путь.": "Invalid path.",
  "Новый ресурс": "New resource",
  "Изменить ресурс": "Edit resource",
  "например, Cartoon FX": "for example, Cartoon FX",
  "Не указан": "Not set",
  "Длительность, с": "Duration, s",
  "Для UI (Canvas)": "For UI (Canvas)",
  "Двигается скриптом": "Moved by a script",
  "Теги через запятую": "Tags, comma-separated",
  "огонь, взрыв": "fire, explosion",
  "Файлы ресурса": "Resource files",
  "Превью: GIF, видео или картинка": "Preview: GIF, video or picture",
  "Кадр для сетки": "Still frame for the grid",
  "Выбрать…": "Choose…",
  Заменить: "Replace",
  "не выбрано": "not chosen",
  есть: "present",
  "Содержимое папки копируется в каталог вместе с .meta, а манифест со списком файлов и их GUID пишется сам. Исходная папка не меняется.":
    "The folder's content is copied into the catalog with its .meta files, and the manifest listing the files and their GUIDs is written for you. The source folder is not changed.",
  "Папка с файлами ресурса": "Folder with the resource's files",
  "Превью ресурса": "Resource preview",
  "Картинка или видео": "Picture or video",
  Картинка: "Picture",
  "Файл не выбран. Выберите его ещё раз.":
    "The file is not chosen. Choose it again.",
  "Недопустимое имя ресурса.": "Invalid resource name.",
  "Ресурс с таким именем уже есть.":
    "A resource with this name already exists.",
  "Папка с файлами ресурса не найдена.":
    "The folder with the resource's files was not found.",
  "Превью — картинка, GIF, WebM или MP4.":
    "A preview is a picture, GIF, WebM or MP4.",
  "Кадр для сетки — картинка PNG, JPG или WebP.":
    "The still frame is a PNG, JPG or WebP picture.",
  "Файл превью не найден.": "The preview file was not found.",
  "В папке слишком много файлов для одного ресурса.":
    "The folder has too many files for one resource.",
  "Папка ресурса больше 4 ГБ.": "The resource folder is larger than 4 GB.",
  "Нельзя положить ресурс внутрь другого ресурса.":
    "A resource cannot be placed inside another resource's folder.",
  "Перечитать папку библиотеки: ресурсы, добавленные вне Orbit":
    "Read the library folder again: resources added outside Orbit",
};
