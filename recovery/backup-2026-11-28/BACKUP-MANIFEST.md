# Backup import manifest

- Source archive: `DigitalComputerOS-Backup.zip`
- Imported: 2026-11-28
- ZIP integrity: verified (`testzip` returned no errors)
- Archive entries: 34 (29 directory entries and 3 files plus archive metadata)
- Imported source files are preserved verbatim in this folder.
- The 29 source directories were empty in the ZIP. Git does not track empty directories, so their exact paths are listed below rather than being presented as implemented modules.
- The original project README and root install/start scripts were not replaced.
- The source install/start scripts contain placeholder logic; they are retained as a historical backup and are not the active Termux launchers.

## Empty directory structure in source archive

```text
computer/
  cpu/
  memory/
  processes/
  scheduler/
operating_system/
  kernel/
  users/
  permissions/
  system/
virtual_machine/
  vm_engine/
  virtual_disk/
  virtual_network/
server/
  web_server/
  api/
  database/
  remote_access/
desktop/
  interface/
  terminal/
  apps/
storage/
  files/
  backups/
  snapshots/
ai/
  agents/
  models/
  assistant/
```
