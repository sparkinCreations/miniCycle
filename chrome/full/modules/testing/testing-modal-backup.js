/**
 * Testing Modal Backup - Backup and restore operations
 *
 * Provides backup listing, restoration, and management functionality.
 *
 * @module testing-modal-backup
 */

import {
    getDeps,
    showNotification,
    appendToTestResults,
    safeAddEventListenerById,
    safeShowConfirmationModal,
    escapeHtml
} from './testing-modal-core.js';
import { isSupportedStoredVersion } from '../utils/schemaVersion.js';
import { DOM_SELECTORS, DOM_CLASSES, STORAGE_KEYS, UI_TIMEOUTS } from '../core/constants.js';
import { getLabel } from '../labels/labelResolver.js';
// Pure, DI-free — shared with the production file-restore path so the testing
// modal's IDB restore applies the SAME structural validation before writing.
import { validateStatePayloadString } from '../utils/dataRecovery.js';

const LITE_STORAGE_KEYS = Object.freeze([
    STORAGE_KEYS.LITE_DATA,
    STORAGE_KEYS.LITE_MODE,
    STORAGE_KEYS.LITE_THEME,
    STORAGE_KEYS.LITE_CYCLES,
    STORAGE_KEYS.LITE_LIFETIME_COMPLETED,
    STORAGE_KEYS.LITE_TODO_DELETED,
    STORAGE_KEYS.LITE_CELEBRATED_BADGES,
    STORAGE_KEYS.LITE_CELEBRATED_CLEARED_BADGES,
    STORAGE_KEYS.LITE_NOTIFICATIONS,
    STORAGE_KEYS.LITE_FOCUS_MODE
]);

function restoreLiteStorageSnapshot(deps, liteStorage) {
    if (!liteStorage || typeof liteStorage !== 'object' || Array.isArray(liteStorage)) {
        return 0;
    }

    const restorableEntries = Object.entries(liteStorage).filter(([key, value]) =>
        LITE_STORAGE_KEYS.includes(key) && typeof value === 'string'
    );
    if (restorableEntries.length === 0) {
        return 0;
    }

    LITE_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
    restorableEntries.forEach(([key, value]) => {
        deps.safeLocalStorageSet(key, value);
    });
    return restorableEntries.length;
}

// ==========================================
// BUTTON SETUP
// ==========================================

/**
 * Setup backup tab button event listeners
 */
export function setupBackupButtons() {
    safeAddEventListenerById("list-available-backups", "click", () => {
        listAvailableBackups();
    });

    safeAddEventListenerById("create-manual-backup", "click", () => {
        createManualBackup();
    });

    safeAddEventListenerById("restore-from-backup", "click", () => {
        restoreFromBackup();
    });

    safeAddEventListenerById("clean-old-backups", "click", () => {
        cleanOldBackups();
    });
}

// ==========================================
// BACKUP FUNCTIONS
// ==========================================

/**
 * List all available backups from IndexedDB and localStorage
 */
export async function listAvailableBackups() {
    const deps = getDeps();
    appendToTestResults(`${getLabel('diagBackup.listHeader')}\n\n`);

    let totalBackups = 0;

    // IndexedDB backups
    if (deps.backupManager) {
        try {
            const { auto, manual, session, test } = await deps.backupManager.listAllBackups();

            if (test && test.length > 0) {
                appendToTestResults(`${getLabel('diagBackup.groupTest')}\n`);
                test.forEach(backup => {
                    const date = new Date(backup.timestamp).toLocaleString();
                    const size = (backup.metadata.size / 1024).toFixed(2);
                    const routines = backup.metadata.cycleCount || '?';
                    appendToTestResults(`  - ${getLabel('diagBackup.entryRoutines', { count: routines, vars: { date, size, count: routines } })}\n`);
                    totalBackups++;
                });
                appendToTestResults("\n");
            }

            if (session && session.length > 0) {
                appendToTestResults(`${getLabel('diagBackup.groupSession')}\n`);
                session.forEach(backup => {
                    const date = new Date(backup.timestamp).toLocaleString();
                    const size = (backup.metadata.size / 1024).toFixed(2);
                    const routines = backup.metadata.cycleCount || '?';
                    appendToTestResults(`  - ${getLabel('diagBackup.entryRoutines', { count: routines, vars: { date, size, count: routines } })}\n`);
                    totalBackups++;
                });
                appendToTestResults("\n");
            }

            if (auto.length > 0) {
                appendToTestResults(`${getLabel('diagBackup.groupAuto')}\n`);
                auto.forEach(backup => {
                    const date = new Date(backup.timestamp).toLocaleString();
                    const size = (backup.metadata.size / 1024).toFixed(2);
                    appendToTestResults(`  - ${getLabel('diagBackup.entryVersion', { vars: { date, size, version: backup.metadata.schemaVersion } })}\n`);
                    totalBackups++;
                });
                appendToTestResults("\n");
            }

            if (manual.length > 0) {
                appendToTestResults(`${getLabel('diagBackup.groupManual')}\n`);
                manual.forEach(backup => {
                    const date = new Date(backup.timestamp).toLocaleString();
                    const size = (backup.metadata.size / 1024).toFixed(2);
                    appendToTestResults(`  - ${getLabel('diagBackup.entryNamed', { vars: { name: backup.name, date, size } })}\n`);
                    totalBackups++;
                });
                appendToTestResults("\n");
            }

            const stats = await deps.backupManager.getStats();
            if (stats) {
                appendToTestResults(`${getLabel('diagBackup.totalStats', { count: stats.totalBackups, vars: { count: stats.totalBackups, sizeMb: stats.totalSizeMB } })}\n\n`);
            }

        } catch (error) {
            appendToTestResults(`${getLabel('diagBackup.idbUnavailable')}\n\n`);
            console.error('Error loading IndexedDB backups:', error);
        }
    }

    // Legacy localStorage backups (pre-IndexedDB manual backups). The retired pre-2.5
    // migration's auto_migration_backup_* snapshots are no longer listed: they hold
    // pre-2.5 data, which nothing can restore any more.
    const legacyBackups = Object.keys(localStorage).filter(key => key.startsWith('miniCycle_backup_'));

    if (legacyBackups.length > 0) {
        appendToTestResults(`${getLabel('diagBackup.groupLegacy')}\n`);
        legacyBackups.sort((a, b) => {
            const timestampA = parseInt(a.replace(/^miniCycle_backup_/, ''));
            const timestampB = parseInt(b.replace(/^miniCycle_backup_/, ''));
            return timestampB - timestampA;
        });

        legacyBackups.forEach(key => {
            const timestamp = key.replace(/^miniCycle_backup_/, '');
            const date = new Date(parseInt(timestamp)).toLocaleString();
            const backupValue = deps.safeLocalStorageGet(key, "");
            const size = (backupValue.length / 1024).toFixed(2);
            appendToTestResults(`  - ${getLabel('diagBackup.entryLegacy', { vars: { date, size, badge: getLabel('diagBackup.badgeManual') } })}\n`);
            totalBackups++;
        });
        appendToTestResults("\n");
    }

    if (totalBackups === 0) {
        appendToTestResults(`${getLabel('diagBackup.noneFound')}\n\n`);
        showNotification(getLabel('notify.noBackupsAvailable'), "info", UI_TIMEOUTS.NOTIFICATION_SHORT);
    } else {
        showNotification(getLabel('notify.backupsFoundCount', { vars: { count: totalBackups } }), "info", UI_TIMEOUTS.NOTIFICATION_SHORT);
    }
}

/**
 * Restore from a selected backup with modal UI
 */
export async function restoreFromBackup() {
    const deps = getDeps();
    appendToTestResults(`${getLabel('diagBackup.preparing')}\n`);

    let allBackups = [];

    // Load IndexedDB backups
    if (deps.backupManager) {
        try {
            const { auto, manual, session, test } = await deps.backupManager.listAllBackups();

            if (test) {
                test.forEach(backup => {
                    allBackups.push({
                        type: 'indexeddb-test',
                        timestamp: backup.timestamp,
                        id: backup.timestamp,
                        name: getLabel('diagBackup.nameTest', { vars: { date: new Date(backup.timestamp).toLocaleString() } }),
                        size: backup.metadata.size,
                        data: null,
                        metadata: backup.metadata
                    });
                });
            }

            if (session) {
                session.forEach(backup => {
                    allBackups.push({
                        type: 'indexeddb-session',
                        timestamp: backup.timestamp,
                        id: backup.timestamp,
                        name: getLabel('diagBackup.nameSession', { vars: { date: new Date(backup.timestamp).toLocaleString() } }),
                        size: backup.metadata.size,
                        data: null,
                        metadata: backup.metadata
                    });
                });
            }

            auto.forEach(backup => {
                allBackups.push({
                    type: 'indexeddb-auto',
                    timestamp: backup.timestamp,
                    id: backup.timestamp,
                    name: getLabel('diagBackup.nameAuto', { vars: { date: new Date(backup.timestamp).toLocaleString() } }),
                    size: backup.metadata.size,
                    data: null,
                    metadata: backup.metadata
                });
            });

            manual.forEach(backup => {
                allBackups.push({
                    type: 'indexeddb-manual',
                    timestamp: backup.timestamp,
                    id: backup.id,
                    name: backup.name,
                    size: backup.metadata.size,
                    data: null,
                    metadata: backup.metadata
                });
            });
        } catch (error) {
            console.warn('Could not load IndexedDB backups:', error);
        }
    }

    // Load localStorage backups (pre-IndexedDB manual backups; see the listing above
    // for why auto_migration_backup_* snapshots are not offered)
    const legacyKeys = Object.keys(localStorage).filter(key => key.startsWith('miniCycle_backup_'));

    legacyKeys.forEach(key => {
        const timestamp = parseInt(key.replace(/^miniCycle_backup_/, ''));
        const backupData = deps.safeLocalStorageGet(key, null);
        allBackups.push({
            type: 'localstorage-manual',
            timestamp,
            id: key,
            name: getLabel('diagBackup.nameLegacy'),
            size: backupData ? backupData.length : 0,
            data: backupData,
            metadata: null
        });
    });

    if (allBackups.length === 0) {
        appendToTestResults(`${getLabel('diagBackup.noneToRestore')}\n\n`);
        showNotification(getLabel('notify.noBackupsRestore'), "error", UI_TIMEOUTS.NOTIFICATION_LONG);
        return;
    }

    allBackups.sort((a, b) => b.timestamp - a.timestamp);

    // Create backup selection modal as native <dialog> for top-layer stacking
    const modal = document.createElement("dialog");
    modal.id = "backup-restore-modal";
    modal.className = "backup-restore-dialog";

    const modalContent = document.createElement("div");
    modalContent.className = "backup-restore-content";

    const header = document.createElement("div");

    const restoreTitle = document.createElement('h3');
    restoreTitle.className = 'backup-restore-title';
    restoreTitle.textContent = getLabel('test.restoreTitle');

    const restoreDesc = document.createElement('p');
    restoreDesc.className = 'backup-restore-description';
    restoreDesc.innerHTML = getLabel('test.restoreDescription').replace('Warning:', '<strong>Warning:</strong>');

    header.appendChild(restoreTitle);
    header.appendChild(restoreDesc);

    const backupList = document.createElement("div");
    backupList.className = "backup-restore-list";

    let selectedBackup = null;

    allBackups.forEach((backup, index) => {
        const date = new Date(backup.timestamp);
        const size = (backup.size / 1024).toFixed(2);

        let typeLabel = '';
        let storageLabel = '';
        if (backup.type === 'indexeddb-auto') {
            typeLabel = `<span class="backup-type-badge auto">[${getLabel('diagBackup.badgeAuto')}]</span>`;
            storageLabel = '<span class="backup-storage-label indexeddb">IndexedDB</span>';
        } else if (backup.type === 'indexeddb-manual') {
            typeLabel = `<span class="backup-type-badge manual">[${getLabel('diagBackup.badgeManual')}]</span>`;
            storageLabel = '<span class="backup-storage-label indexeddb">IndexedDB</span>';
        } else if (backup.type === 'indexeddb-test') {
            typeLabel = `<span class="backup-type-badge test">[${getLabel('diagBackup.badgeTest')}]</span>`;
            storageLabel = '<span class="backup-storage-label indexeddb">IndexedDB</span>';
        } else if (backup.type === 'indexeddb-session') {
            typeLabel = `<span class="backup-type-badge session">[${getLabel('diagBackup.badgeSession')}]</span>`;
            storageLabel = '<span class="backup-storage-label indexeddb">IndexedDB</span>';
        } else {
            typeLabel = `<span class="backup-type-badge legacy-manual">[${getLabel('diagBackup.badgeLegacyManual')}]</span>`;
            storageLabel = '<span class="backup-storage-label localstorage">localStorage</span>';
        }

        const latestLabel = index === 0 ? `<span class="backup-latest-label"> (${getLabel('diagBackup.latest')})</span>` : '';

        const backupItem = document.createElement("div");
        backupItem.className = "backup-item";

        backupItem.innerHTML = `
            <div class="backup-item-date">
                ${date.toLocaleString()} ${typeLabel}${latestLabel}
            </div>
            <div class="backup-item-details">
                ${getLabel('diagBackup.sizeKb', { vars: { size } })} - ${storageLabel}
                ${backup.metadata ? ` - v${escapeHtml(String(backup.metadata.schemaVersion))}` : ''}
            </div>
            <div class="backup-item-name">
                ${escapeHtml(backup.name)}
            </div>
        `;

        backupItem.addEventListener("click", () => {
            document.querySelectorAll(DOM_SELECTORS.BACKUP_ITEM).forEach(item => {
                item.classList.remove(DOM_CLASSES.SELECTED);
            });

            backupItem.classList.add(DOM_CLASSES.SELECTED);
            selectedBackup = backup;

            restoreBtn.disabled = false;
        });

        backupList.appendChild(backupItem);
    });

    const buttonsContainer = document.createElement("div");
    buttonsContainer.className = "backup-restore-buttons";

    const cancelBtn = document.createElement("button");
    cancelBtn.textContent = getLabel('test.cancel');
    cancelBtn.className = "backup-restore-cancel";

    const restoreBtn = document.createElement("button");
    restoreBtn.textContent = getLabel('test.restoreSelected');
    restoreBtn.disabled = true;
    restoreBtn.className = "backup-restore-confirm";

    cancelBtn.addEventListener("click", () => {
        if (modal.open) modal.close();
        modal.remove();
        appendToTestResults(`${getLabel('diagBackup.restoreCancelled')}\n\n`);
    });

    restoreBtn.addEventListener("click", async () => {
        if (!selectedBackup) return;

        const backupDate = new Date(selectedBackup.timestamp).toLocaleString();
        const backupType = selectedBackup.type.includes('test') ? getLabel('diagBackup.badgeTest') :
                           selectedBackup.type.includes('session') ? getLabel('diagBackup.badgeSession') :
                           selectedBackup.type.includes('auto') ? getLabel('diagBackup.badgeAuto') : getLabel('diagBackup.badgeManual');
        const storage = selectedBackup.type.includes('indexeddb') ? 'IndexedDB' : 'localStorage';

        safeShowConfirmationModal({
            title: getLabel('test.confirmRestoreTitle'),
            message: `${getLabel('diagBackup.confirmReplace')}\n\n` +
                     `${getLabel('diagBackup.confirmSelected', { vars: { name: selectedBackup.name } })}\n` +
                     `${getLabel('diagBackup.confirmDate', { vars: { date: backupDate } })}\n` +
                     `${getLabel('diagBackup.confirmType', { vars: { type: backupType, storage } })}\n\n` +
                     `${getLabel('diagBackup.confirmProceed')}\n\n` +
                     getLabel('diagBackup.confirmIrreversible'),
            confirmText: getLabel('test.restore'),
            cancelText: getLabel('test.cancel'),
            callback: async (confirmed) => {
                if (!confirmed) {
                    appendToTestResults(`${getLabel('diagBackup.confirmDeclined')}\n\n`);
                    return;
                }

                try {
                    appendToTestResults(`${getLabel('diagBackup.restoring', { vars: { name: selectedBackup.name } })}\n`);

                    // Create safety backup
                    appendToTestResults(`${getLabel('diagBackup.safetyCreating')}\n`);
                    try {
                        if (deps.backupManager) {
                            await deps.backupManager.createManualBackup(getLabel('diagBackup.nameSafety', { vars: { date: new Date().toLocaleString() } }));
                            appendToTestResults(`${getLabel('diagBackup.safetyCreated')}\n`);
                        }
                    } catch (backupErr) {
                        appendToTestResults(`${getLabel('diagBackup.safetyFailed', { vars: { error: backupErr.message } })}\n`);
                    }

                    // Undo snapshots are per routine; a whole-document restore cannot
                    // be undone by them, only half-reverted (one routine's old tasks
                    // over restored settings and progress). The safety backup above is
                    // the way back, so the stack goes — as in the Settings restore.
                    try {
                        await deps.clearAllUndoHistory?.();
                        appendToTestResults(`${getLabel('diagBackup.undoCleared')}\n`);
                    } catch (undoErr) {
                        appendToTestResults(`${getLabel('diagBackup.undoClearFailed', { vars: { error: undoErr.message } })}\n`);
                    }

                    // Neutralize AppState to prevent auto-save
                    if (deps.AppState) {
                        if (deps.AppState.saveTimeout) {
                            clearTimeout(deps.AppState.saveTimeout);
                            deps.AppState.saveTimeout = null;
                            appendToTestResults(`${getLabel('diagBackup.saveTimeoutCleared')}\n`);
                        }
                        deps.AppState.data = null;
                        appendToTestResults(`${getLabel('diagBackup.stateNullified')}\n`);
                    }

                    let restoredData = null;

                    // Handle IndexedDB backups
                    if (selectedBackup.type.includes('indexeddb')) {
                        const backupType = selectedBackup.type === 'indexeddb-test' ? 'test' :
                                           selectedBackup.type === 'indexeddb-session' ? 'session' :
                                           selectedBackup.type === 'indexeddb-auto' ? 'auto' : 'manual';
                        restoredData = await deps.backupManager.restoreBackup(selectedBackup.id, backupType, { format: 'portable' });

                        if (!restoredData) {
                            throw new Error(getLabel('diagBackup.errorLoadFailed'));
                        }

                        const isPortableSchema = isSupportedStoredVersion(restoredData) &&
                            typeof restoredData.miniCycleData === 'string';
                        const isSupportedSchema = isSupportedStoredVersion(restoredData);

                        if (isPortableSchema) {
                            // Same structural gate as the production file-restore
                            // path — a version-string match alone let ANY payload
                            // reach localStorage.
                            if (!validateStatePayloadString(restoredData.miniCycleData)) {
                                throw new Error(getLabel('diagBackup.errorPayloadInvalid'));
                            }
                            localStorage.setItem(STORAGE_KEYS.DATA, restoredData.miniCycleData);
                            appendToTestResults(`${getLabel('diagBackup.restoredToStorage')}\n`);
                            const liteKeysRestored = restoreLiteStorageSnapshot(deps, restoredData.liteStorage);
                            if (liteKeysRestored > 0) {
                                appendToTestResults(`${getLabel('diagBackup.liteKeysRestored', { count: liteKeysRestored, vars: { count: liteKeysRestored } })}\n`);
                            }
                        } else if (isSupportedSchema) {
                            localStorage.setItem(STORAGE_KEYS.DATA, JSON.stringify(restoredData));
                            appendToTestResults(`${getLabel('diagBackup.restoredToStorage')}\n`);
                        } else {
                            // Pre-2.5 backup: the migration that converted it was retired
                            // Sep 2026. Refuse BEFORE touching current data.
                            throw new Error(getLabel('diagBackup.errorPre25'));
                        }

                    } else {
                        // Handle localStorage backups (legacy)
                        const backupData = deps.safeLocalStorageGet(selectedBackup.id, null);
                        const parsed = deps.safeJSONParse(backupData, null);
                        if (!parsed) {
                            throw new Error(getLabel('diagBackup.errorParseFailed'));
                        }

                        const isSupportedSchema = isSupportedStoredVersion(parsed);

                        if (isSupportedSchema) {
                            localStorage.setItem(STORAGE_KEYS.DATA, JSON.stringify(parsed));
                            appendToTestResults(`${getLabel('diagBackup.restoredFromLegacy')}\n`);
                        } else {
                            // Pre-2.5 content (see the IndexedDB branch above) — refuse
                            // before touching current data.
                            throw new Error(getLabel('diagBackup.errorPre25'));
                        }
                    }

                    appendToTestResults(`${getLabel('diagBackup.restoreSuccess')}\n`);
                    appendToTestResults(`${getLabel('diagBackup.reloading')}\n\n`);

                    if (modal.open) modal.close();
                    modal.remove();
                    showNotification(getLabel('notify.testRestoreSuccess'), "success", UI_TIMEOUTS.NOTIFICATION_LONG);

                    setTimeout(() => location.reload(), 1500);

                } catch (error) {
                    appendToTestResults(`${getLabel('diagBackup.restoreFailed', { vars: { error: error.message } })}\n\n`);
                    showNotification(getLabel('notify.testRestoreFailed'), "error", UI_TIMEOUTS.NOTIFICATION_LONG);
                    console.error("Backup restore error:", error);
                }
            }
        });
    });

    buttonsContainer.appendChild(cancelBtn);
    buttonsContainer.appendChild(restoreBtn);

    modalContent.appendChild(header);
    modalContent.appendChild(backupList);
    modalContent.appendChild(buttonsContainer);
    modal.appendChild(modalContent);

    modal.addEventListener("click", (e) => {
        if (e.target === modal) {
            if (modal.open) modal.close();
            modal.remove();
            appendToTestResults(`${getLabel('diagBackup.restoreCancelled')}\n\n`);
        }
    });

    // Handle ESC key via native dialog cancel event
    modal.addEventListener("cancel", (e) => {
        e.preventDefault();
        if (modal.open) modal.close();
        modal.remove();
        appendToTestResults(`${getLabel('diagBackup.restoreCancelled')}\n\n`);
    });

    document.body.appendChild(modal);
    modal.showModal();

    const autoCount = allBackups.filter(b => b.type.includes('auto')).length;
    const manualCount = allBackups.filter(b => b.type.includes('manual')).length;

    appendToTestResults(`${getLabel('diagBackup.foundSummary', { count: allBackups.length, vars: { count: allBackups.length, auto: autoCount, manual: manualCount } })}\n`);
    appendToTestResults(`${getLabel('diagBackup.selectPrompt')}\n\n`);

    showNotification(getLabel('notify.selectBackupRestore', { vars: { count: allBackups.length } }), "info", UI_TIMEOUTS.NOTIFICATION_LONG);
}

/**
 * Create a manual backup
 */
export async function createManualBackup() {
    const deps = getDeps();
    appendToTestResults(`${getLabel('diagBackup.createStart')}\n`);

    if (!deps.backupManager) {
        appendToTestResults(`${getLabel('diagBackup.managerUnavailable')}\n\n`);
        showNotification(getLabel('notify.backupSystemNotLoaded'), "error", UI_TIMEOUTS.NOTIFICATION_LONG);
        return;
    }

    const defaultName = getLabel('diagBackup.nameManual', { vars: { date: new Date().toLocaleString() } });
    const backupName = prompt(getLabel('diagBackup.namePrompt'), defaultName);

    if (!backupName) {
        appendToTestResults(`${getLabel('diagBackup.createCancelled')}\n\n`);
        showNotification(getLabel('notify.backupCancelled'), "info", UI_TIMEOUTS.NOTIFICATION_SHORT);
        return;
    }

    try {
        const success = await deps.backupManager.createManualBackup(backupName);

        if (success) {
            const stats = await deps.backupManager.getStats();
            const totalBackups = stats ? stats.totalBackups : '?';

            appendToTestResults(`${getLabel('diagBackup.createSuccess')}\n`);
            appendToTestResults(`${getLabel('diagBackup.createName', { vars: { name: backupName } })}\n`);
            appendToTestResults(`${getLabel('diagBackup.createTotal', { vars: { count: totalBackups } })}\n\n`);

            showNotification(getLabel('notify.testBackupCreated', { vars: { name: backupName } }), "success", UI_TIMEOUTS.NOTIFICATION_LONG);
        } else {
            throw new Error(getLabel('diagBackup.errorCreateFalse'));
        }

    } catch (error) {
        appendToTestResults(`${getLabel('diagBackup.createFailed', { vars: { error: error.message } })}\n\n`);
        showNotification(getLabel('notify.testBackupFailed'), "error", UI_TIMEOUTS.NOTIFICATION_LONG);
        console.error('Manual backup error:', error);
    }
}

/**
 * Clean old localStorage backups (older than 7 days)
 */
export function cleanOldBackups() {
    appendToTestResults(`${getLabel('diagBackup.cleanStart')}\n`);

    const backupKeys = Object.keys(localStorage).filter(key => key.startsWith('miniCycle_backup_'));
    const oneWeekAgo = Date.now() - (7 * 24 * 60 * 60 * 1000);
    let cleaned = 0;

    backupKeys.forEach(key => {
        const timestamp = parseInt(key.replace('miniCycle_backup_', ''));
        if (timestamp < oneWeekAgo) {
            localStorage.removeItem(key);
            cleaned++;
        }
    });

    appendToTestResults(`${getLabel('diagBackup.cleaned', { count: cleaned, vars: { count: cleaned } })}\n`);
    appendToTestResults(`${getLabel('diagBackup.remaining', { vars: { count: backupKeys.length - cleaned } })}\n\n`);
    showNotification(getLabel('notify.backupsCleaned', { vars: { count: cleaned } }), "success", UI_TIMEOUTS.NOTIFICATION_SHORT);
}
