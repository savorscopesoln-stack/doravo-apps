/* electron-builder afterPack: put the Doravo icon and version details on "Doravo Core.exe".
   (signAndEditExecutable is off so the build runs on Linux without Wine; resedit does it in JS.) */
const fs = require("fs");
const path = require("path");

exports.default = async function afterPack(ctx) {
  if (ctx.electronPlatformName !== "win32") return;
  const ResEdit = await import("resedit");
  const R = ResEdit.default || ResEdit;
  const exePath = path.join(ctx.appOutDir, `${ctx.packager.appInfo.productFilename}.exe`);
  const version = ctx.packager.appInfo.version;
  const [a, b, c] = version.split(".").map((n) => parseInt(n, 10) || 0);

  const exe = R.NtExecutable.from(fs.readFileSync(exePath));
  const res = R.NtExecutableResource.from(exe);

  const iconFile = R.Data.IconFile.from(fs.readFileSync(path.join(__dirname, "icon.ico")));
  const groups = R.Resource.IconGroupEntry.fromEntries(res.entries);
  const id = groups.length ? groups[0].id : 1;
  const lang = groups.length ? groups[0].lang : 1033;
  R.Resource.IconGroupEntry.replaceIconsForResource(res.entries, id, lang, iconFile.icons.map((i) => i.data));

  const vi = R.Resource.VersionInfo.fromEntries(res.entries)[0] || R.Resource.VersionInfo.createEmpty();
  vi.setFileVersion(a, b, c, 0, 1033);
  vi.setProductVersion(a, b, c, 0, 1033);
  vi.setStringValues({ lang: 1033, codepage: 1200 }, {
    CompanyName: "Doravo",
    FileDescription: "Doravo Core",
    ProductName: "Doravo Core",
    InternalName: "Doravo Core",
    OriginalFilename: "Doravo Core.exe",
    LegalCopyright: "© 2026 Doravo",
    FileVersion: version,
    ProductVersion: version,
  });
  vi.outputToResourceEntries(res.entries);
  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
  console.log(`  • afterPack: icon and version ${version} written to ${path.basename(exePath)}`);
};
