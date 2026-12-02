# Shared Orbit controls

## Select

`src/app/presentation/Select.tsx` renders a select-only combobox and a portalled listbox. Welcome language, Settings language, completion filters and label filters use this component. Other native selectors have not been migrated.

The previous native language popup used Windows' light menu in the dark application. The existing `Popover` provides action menus with a details/summary trigger; it does not provide option selection or combobox keyboard behavior. `Select` owns only presentation, positioning and interaction. It accepts values/options and reports a choice; it does not access settings, commands or storage.

| Property | Meaning |
| --- | --- |
| `label` | Localized accessible name |
| `value` | Current value |
| `options` | `{ value, label }` entries with stable values |
| `onChange` | Reports a confirmed choice when it differs from the value |
| `busy` | Prevents another selection while a command settles; retains focus and brightness |

| State | Appearance and behavior |
| --- | --- |
| Closed | Glass Control material, current option and chevron |
| Open | Glass Panel list; check identifies the current choice |
| Navigated / hovered | Glass Accent highlights the active option without committing it |
| Busy | Immediate local choice, `aria-busy` / `aria-disabled`, progress cursor |
| Failed save | The caller restores the committed choice and the shared controller reports the error |

The language adapter keeps a pending choice until `settings.update` settles. Board filters are local ViewModel state and update synchronously. Labels keep their original user-authored text.

Keyboard behavior follows the [WAI select-only combobox pattern](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-select-only/): arrows open/navigate, Home/End select an edge for navigation, Page Up/Down move through long lists, printable characters search labels, Enter/Space confirm, Tab confirms and advances focus, Escape cancels exploration. Clicking outside dismisses without committing an explored option. DOM focus remains on the trigger; `aria-activedescendant` identifies the active option and it is scrolled into view.

The popup uses the containing dialog's ownership marker so the first Escape closes the list and the next can close the dialog. Positioning responds to scroll/resize, opens above when needed, and constrains the list to the viewport. Colors and depth use the existing material tokens, with no added library.

## Card feedback

Dragged cards and columns retain their normal opacity. A dashed mint source border and the drag overlay identify the move; drop animation no longer hides the source. Completed card titles retain the same contrast. Completion is shown by the checked circle and existing date/status indicators.

`CompletionToggle` shows its pending value immediately. During a command it exposes `aria-busy` / `aria-disabled` and ignores repeated activation while preserving focus and full brightness. After an error it follows committed state again; persistence rules are unchanged.

## Verification

- `scripts/language-test.cjs`: keyboard/mouse, Escape ownership, Tab, typeahead, resize, delayed failed save/retry, both placements/languages and restart.
- `scripts/quick-fixes-test.cjs`: real card/list drag/drop/cancel, sampled opacity during drop and delayed moves, immediate completion, failed completion/retry, deletion and restart.
- `scripts/ui-test.cjs` and `scripts/tasks-view-test.cjs`: label/completion filters, task workflows, keyboard movement, auto-scroll and reduced motion.
- `scripts/constellations-test.cjs`: Settings language and existing idea workflows.

These checks exercise Electron and keyboard semantics. They are not a screen-reader certification or a full accessibility audit.
