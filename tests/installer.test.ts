import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import {
  chooseDataDir,
  installerEvent,
  updateExeArgs,
} from "../src/app/main/installation";

const base = {
  home: null,
  packaged: true,
  appRoot: "C:\\Users\\u\\AppData\\Local\\Orbit\\app-0.2.0",
  appData: "C:\\Users\\u\\AppData\\Roaming",
};

test("an installed copy keeps data outside the program folder", () => {
  const dir = chooseDataDir(base);
  assert.equal(
    dir,
    path.join("C:\\Users\\u\\AppData\\Roaming", "MyWorkspace", "data"),
  );
  assert(!dir.startsWith(base.appRoot));
  assert(!dir.toLowerCase().includes("\\local\\orbit"));
});

test("the repository's .room-home and MYWORKSPACE_DATA_DIR keep their data", () => {
  assert.equal(
    chooseDataDir({ ...base, home: "A:\\MyWorkspace" }),
    path.join("A:\\MyWorkspace", "data"),
  );
  assert.equal(
    chooseDataDir({
      ...base,
      home: "A:\\MyWorkspace",
      override: "A:\\MyWorkspace\\work\\t1",
    }),
    path.resolve("A:\\MyWorkspace\\work\\t1"),
  );
  assert.equal(
    chooseDataDir({ ...base, packaged: false, appRoot: "D:\\src" }),
    path.join("D:\\src", "data"),
  );
});

test("installer events make, renew and remove shortcuts, then quit", () => {
  const event = (flag: string) => installerEvent(["Orbit.exe", flag]);
  assert.deepEqual(updateExeArgs(event("--squirrel-install"), "Orbit.exe"), [
    "--createShortcut=Orbit.exe",
    "--shortcut-locations=StartMenu,Desktop",
  ]);
  assert.deepEqual(updateExeArgs(event("--squirrel-updated"), "Orbit.exe"), [
    "--createShortcut=Orbit.exe",
    "--shortcut-locations=StartMenu",
  ]);
  assert.deepEqual(updateExeArgs(event("--squirrel-uninstall"), "Orbit.exe"), [
    "--removeShortcut=Orbit.exe",
    "--shortcut-locations=StartMenu,Desktop",
  ]);
  assert.deepEqual(
    updateExeArgs(event("--squirrel-obsolete"), "Orbit.exe"),
    [],
  );
  // First run after install and ordinary starts open the app.
  assert.equal(updateExeArgs(event("--squirrel-firstrun"), "Orbit.exe"), null);
  assert.equal(installerEvent(["Orbit.exe"]), null);
  assert.equal(
    installerEvent(["Orbit.exe", "C:\\a\\--squirrel-install"]),
    null,
  );
});
