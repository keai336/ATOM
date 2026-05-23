interface LegacyMigrationAdapter {
  exists(path: string): Promise<boolean>;
  mkdir(path: string): Promise<void>;
  copy(src: string, dest: string): Promise<void>;
  list(path: string): Promise<{ files: string[]; folders: string[] }>;
}

export async function runSelfHealingMigration(adapter: LegacyMigrationAdapter): Promise<void> {
  const oldPath = ".obsidian/plugins/lifeos-indexeddb-runtime";
  const newPath = ".obsidian/plugins/atom";

  if (!(await adapter.exists(oldPath))) return;
  if (!(await adapter.exists(newPath))) {
    await adapter.mkdir(newPath);
  }

  const oldConfigPath = `${oldPath}/data.json`;
  const newConfigPath = `${newPath}/data.json`;
  if (await adapter.exists(oldConfigPath) && !(await adapter.exists(newConfigPath))) {
    await adapter.copy(oldConfigPath, newConfigPath);
    console.log("[atom migration] migrated data.json from the legacy plugin folder.");
  }

  const oldLifeOSPath = `${oldPath}/.lifeos`;
  const newAtomPath = `${newPath}/.atom`;
  if (await adapter.exists(oldLifeOSPath) && !(await adapter.exists(newAtomPath))) {
    await migrateDirectory(adapter, oldLifeOSPath, newAtomPath);
    console.log("[atom migration] migrated legacy .lifeos snapshots into .atom.");
  }
}

async function migrateDirectory(adapter: LegacyMigrationAdapter, src: string, dest: string): Promise<void> {
  if (!(await adapter.exists(dest))) {
    await adapter.mkdir(dest);
  }
  const list = await adapter.list(src);
  for (const file of list.files) {
    const relativePath = file.substring(src.length + 1);
    const destFilePath = `${dest}/${relativePath}`;
    const parentDir = destFilePath.substring(0, destFilePath.lastIndexOf("/"));
    if (!(await adapter.exists(parentDir))) {
      await adapter.mkdir(parentDir);
    }
    await adapter.copy(file, destFilePath);
  }
  for (const dir of list.folders) {
    const relativePath = dir.substring(src.length + 1);
    await migrateDirectory(adapter, dir, `${dest}/${relativePath}`);
  }
}
