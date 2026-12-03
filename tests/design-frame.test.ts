// What the design editor frame may do beyond the app lockdown (frameRules).
import test from "node:test";
import assert from "node:assert/strict";
import {
  isAllowedFrameNavigation,
  isEditorDownload,
  isEditorPermission,
} from "../src/platform/design-editor/frameRules";

test("only the design editor frame gets clipboard, fonts and its own downloads", () => {
  assert.equal(
    isEditorPermission("clipboard-read", "room-design://editor/"),
    true,
  );
  assert.equal(
    isEditorPermission("local-fonts", "room-design://editor/?lang=ru"),
    true,
  );
  assert.equal(
    isEditorPermission("clipboard-read", "room://app/index.html"),
    false,
  );
  assert.equal(
    isEditorPermission("clipboard-read", "room-preview://html/abc"),
    false,
  );
  assert.equal(isEditorPermission("media", "room-design://editor/"), false);
  assert.equal(isEditorPermission("local-fonts", undefined), false);
  assert.equal(isEditorDownload("blob:room-design://editor/1f2e"), true);
  assert.equal(isEditorDownload("blob:room://app/1f2e"), false);
  assert.equal(isEditorDownload("https://example.com/a.png"), false);
  const editor = "room-design://editor/?embedder=room%3A%2F%2Fapp";
  assert.equal(isAllowedFrameNavigation("about:blank", editor), true);
  assert.equal(isAllowedFrameNavigation("", "room-preview://html/abc"), true);
  assert.equal(
    isAllowedFrameNavigation(editor, "room-design://editor/?x=1"),
    true,
  );
  assert.equal(
    isAllowedFrameNavigation(editor, "room-preview://html/abc"),
    false,
  );
  assert.equal(
    isAllowedFrameNavigation(editor, "room://app/index.html"),
    false,
  );
  assert.equal(isAllowedFrameNavigation(editor, "https://example.com/"), false);
  assert.equal(isAllowedFrameNavigation("about:blank", "file:///C:/"), false);
  assert.equal(isAllowedFrameNavigation(editor, "about:blank"), true);
});
