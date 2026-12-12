"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendOsNotification = sendOsNotification;
exports.sendTestNotification = sendTestNotification;
const node_child_process_1 = require("node:child_process");
function escapeXml(s) {
    return s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;')
        .replace(/[\r\n]+/g, ' ');
}
function escapeSingleQuotes(s) {
    return s.replace(/'/g, "''").replace(/[\r\n]+/g, ' ');
}
/**
 * Fires a lightweight, non-blocking native OS notification with zero native dependencies.
 */
function sendOsNotification(title, body) {
    const safeTitle = title.slice(0, 120);
    const safeBody = body.slice(0, 240);
    try {
        if (process.platform === 'win32') {
            const xml = `<toast><visual><binding template="ToastGeneric"><text>${escapeXml(safeTitle)}</text><text>${escapeXml(safeBody)}</text></binding></visual></toast>`;
            const psScript = `
try {
  [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
  [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null
  $doc = New-Object Windows.Data.Xml.Dom.XmlDocument
  $doc.LoadXml('${escapeSingleQuotes(xml)}')
  $toast = [Windows.UI.Notifications.ToastNotification]::new($doc)
  $appId = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe'
  [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId).Show($toast)
} catch {
  Add-Type -AssemblyName System.Windows.Forms
  $n = New-Object System.Windows.Forms.NotifyIcon
  $n.Icon = [System.Drawing.SystemIcons]::Warning
  $n.Visible = $true
  $n.ShowBalloonTip(5000, '${escapeSingleQuotes(safeTitle)}', '${escapeSingleQuotes(safeBody)}', [System.Windows.Forms.ToolTipIcon]::Warning)
  Start-Sleep -Milliseconds 5200
  $n.Dispose()
}
`;
            const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
            const child = (0, node_child_process_1.spawn)('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-EncodedCommand', encoded], { stdio: 'ignore', windowsHide: true });
            child.unref();
        }
        else if (process.platform === 'darwin') {
            const script = `display notification "${safeBody.replace(/"/g, '\\"')}" with title "${safeTitle.replace(/"/g, '\\"')}"`;
            const child = (0, node_child_process_1.spawn)('osascript', ['-e', script], { detached: true, stdio: 'ignore' });
            child.unref();
        }
        else {
            const child = (0, node_child_process_1.spawn)('notify-send', [safeTitle, safeBody], { detached: true, stdio: 'ignore' });
            child.unref();
        }
    }
    catch {
        // Notifications are best-effort; never crash the background daemon
    }
}
/**
 * Sends a test OS notification and awaits the notifier command exit so
 * `foxback test-alert` can report whether the OS accepted it.
 */
function sendTestNotification() {
    const title = 'Foxback · Test Alert';
    const body = 'OS pop-ups are working! Foxback will alert you here if an AI agent loops or spikes.';
    return new Promise((resolve) => {
        try {
            let child;
            if (process.platform === 'win32') {
                const xml = `<toast><visual><binding template="ToastGeneric"><text>${escapeXml(title)}</text><text>${escapeXml(body)}</text></binding></visual></toast>`;
                const psScript = `
try {
  [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
  [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null
  $doc = New-Object Windows.Data.Xml.Dom.XmlDocument
  $doc.LoadXml('${escapeSingleQuotes(xml)}')
  $toast = [Windows.UI.Notifications.ToastNotification]::new($doc)
  $appId = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe'
  [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId).Show($toast)
} catch {
  Add-Type -AssemblyName System.Windows.Forms
  $n = New-Object System.Windows.Forms.NotifyIcon
  $n.Icon = [System.Drawing.SystemIcons]::Info
  $n.Visible = $true
  $n.ShowBalloonTip(4000, '${escapeSingleQuotes(title)}', '${escapeSingleQuotes(body)}', [System.Windows.Forms.ToolTipIcon]::Info)
  Start-Sleep -Milliseconds 4200
  $n.Dispose()
}
`;
                const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
                child = (0, node_child_process_1.spawn)('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-EncodedCommand', encoded], { stdio: 'ignore', windowsHide: true });
            }
            else if (process.platform === 'darwin') {
                const script = `display notification "${body.replace(/"/g, '\\"')}" with title "${title.replace(/"/g, '\\"')}"`;
                child = (0, node_child_process_1.spawn)('osascript', ['-e', script], { stdio: 'ignore' });
            }
            else {
                child = (0, node_child_process_1.spawn)('notify-send', [title, body], { stdio: 'ignore' });
            }
            child.on('error', (err) => resolve({ ok: false, error: err.message }));
            child.on('exit', (code) => {
                if (code === 0)
                    resolve({ ok: true });
                else
                    resolve({ ok: false, error: `Notification command exited with code ${code ?? 'unknown'}` });
            });
        }
        catch (err) {
            resolve({ ok: false, error: err instanceof Error ? err.message : String(err) });
        }
    });
}
