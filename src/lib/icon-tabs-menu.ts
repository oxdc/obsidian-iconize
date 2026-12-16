import { Menu, TFile, WorkspaceLeaf } from 'obsidian';
import IconizePlugin, { FolderIconObject } from '@app/main';
import emoji from '@app/emoji';
import IconsPickerModal from '@app/ui/icons-picker-modal';
import ChangeColorModal from '@app/ui/change-color-modal';
import iconTabs from './icon-tabs';
import { IconCache } from './icon-cache';
import dom from './util/dom';

const getFileOfLeaf = (
  plugin: IconizePlugin,
  leaf: WorkspaceLeaf,
): TFile | null => {
  const filePath = leaf.getViewState().state?.file as string | undefined;
  const file = filePath
    ? plugin.app.vault.getAbstractFileByPath(filePath)
    : null;
  return file instanceof TFile ? file : null;
};

const hasOwnIcon = (plugin: IconizePlugin, file: TFile): boolean => {
  const filePathData = plugin.getData()[file.path];
  return (
    !!filePathData &&
    (typeof filePathData === 'string' ||
      (filePathData as FolderIconObject).iconName !== null)
  );
};

const replaceVerticalSetIcon = (menu: Menu, addItems: () => void): void => {
  // @ts-expect-error Private API
  const items: unknown[] = menu.items;
  const index = items.findIndex(
    (item) => (item as { VTMenuAction?: string }).VTMenuAction === 'set-icon',
  );
  if (index === -1) return;
  items.splice(index, 1);

  const start = items.length;
  addItems();
  const added = items.splice(start, items.length - start);
  items.splice(index, 0, ...added);
};

const onTabMenu = (
  plugin: IconizePlugin,
  menu: Menu,
  leaf: WorkspaceLeaf,
): void => {
  const file = getFileOfLeaf(plugin, leaf);
  if (!file) return;
  replaceVerticalSetIcon(menu, () => addIconMenuItems(plugin, menu, file));
};

const onTabsMenu = (
  plugin: IconizePlugin,
  menu: Menu,
  leaves: WorkspaceLeaf[],
): void => {
  const files = leaves
    .map((leaf) => getFileOfLeaf(plugin, leaf))
    .filter((file): file is TFile => file !== null);
  if (files.length === 0) return;
  replaceVerticalSetIcon(menu, () => addIconsMenuItems(plugin, menu, files));
};

const addIconMenuItems = (
  plugin: IconizePlugin,
  menu: Menu,
  file: TFile,
): void => {
  menu.addItem((item) => {
    item.setTitle('Change icon');
    item.setIcon('hashtag');
    item.setSection('customization');
    item.onClick(() => {
      const modal = new IconsPickerModal(plugin.app, plugin, file.path);
      modal.open();
      modal.onSelect = (iconName: string): void =>
        updateNativeTabAndTitle(plugin, file, iconName);
    });
  });

  const filePathData = plugin.getData()[file.path];
  // Only add remove icon menu item when the file path exists in the data.
  // We do not want to show this menu item for e.g. custom rules.
  if (hasOwnIcon(plugin, file)) {
    const icon =
      typeof filePathData === 'string'
        ? filePathData
        : (filePathData as FolderIconObject).iconName;

    if (!emoji.isEmoji(icon)) {
      menu.addItem((item) => {
        item.setTitle('Change color of icon');
        item.setIcon('palette');
        item.setSection('customization');
        item.onClick(() => {
          const modal = new ChangeColorModal(plugin.app, plugin, file.path);
          modal.open();
        });
      });
    }

    menu.addItem((item) => {
      item.setTitle('Remove icon');
      item.setIcon('trash');
      item.setSection('customization');
      item.onClick(async () => {
        await plugin.removeSingleIcon(file);
      });
    });
  }
};

const addIconsMenuItems = (
  plugin: IconizePlugin,
  menu: Menu,
  files: TFile[],
): void => {
  const isSingle = files.length === 1;
  menu.addItem((item) => {
    item.setTitle(isSingle ? 'Change icon' : `Change ${files.length} icons`);
    item.setIcon('hashtag');
    item.setSection('customization');
    item.onClick(() => {
      const [firstFile, ...otherFiles] = files;
      const modal = new IconsPickerModal(plugin.app, plugin, firstFile.path);
      modal.open();

      modal.onSelect = (iconName: string): void => {
        // The picker saves only its own path after this returns. Store the
        // other notes first so the queued writes include every selected tab.
        for (const file of otherFiles) {
          plugin.addFolderIcon(file.path, iconName);
        }
        for (const file of files) {
          dom.createIconNode(plugin, file.path, iconName);
          updateNativeTabAndTitle(plugin, file, iconName);
        }
      };
    });
  });

  const filesWithOwnIcon = files.filter((file) => hasOwnIcon(plugin, file));
  if (filesWithOwnIcon.length > 0) {
    menu.addItem((item) => {
      item.setTitle(isSingle ? 'Remove icon' : `Remove ${files.length} icons`);
      item.setIcon('trash');
      item.setSection('customization');
      item.onClick(async () => {
        for (const file of filesWithOwnIcon) {
          await plugin.removeSingleIcon(file);
        }
      });
    });
  }
};

const updateNativeTabAndTitle = (
  plugin: IconizePlugin,
  file: TFile,
  iconName: string,
): void => {
  IconCache.getInstance().set(file.path, {
    iconNameWithPrefix: iconName,
  });

  // Update icon in tab when setting is enabled.
  if (plugin.getSettings().iconInTabsEnabled) {
    const tabLeaves = iconTabs.getTabLeavesOfFilePath(plugin, file.path);
    for (const tabLeaf of tabLeaves) {
      iconTabs.update(plugin, iconName, tabLeaf.tabHeaderInnerIconEl);
    }
  }

  // Update icon in title when setting is enabled.
  if (plugin.getSettings().iconInTitleEnabled) {
    plugin.addIconInTitle(iconName);
  }
};

// Registers the Vertical Tabs menu handlers. No-op when Vertical Tabs is not installed.
// prettier-ignore
const register = (plugin: IconizePlugin): void => {
  plugin.registerEvent(
    // @ts-expect-error Vertical Tabs API
    plugin.app.workspace.on('vertical-tabs:on-tab-menu',
      (menu: Menu, leaf: WorkspaceLeaf) => onTabMenu(plugin, menu, leaf),
    ),
  );

  plugin.registerEvent(
    // @ts-expect-error Vertical Tabs API
    plugin.app.workspace.on('vertical-tabs:on-tabs-menu',
      (menu: Menu, leaves: WorkspaceLeaf[]) => onTabsMenu(plugin, menu, leaves),
    ),
  );
};

export default { register };
