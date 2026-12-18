const SHEET_NAME = 'ChatMessages';

function doGet(e) {
  const callback = e && e.parameter && e.parameter.callback;

  try {
    const sheet = getMessagesSheet_();
    const rows = sheet.getDataRange().getValues().slice(1);
    const messages = rows
      .filter(row => row[0] || row[1])
      .map(row => ({
        user: String(row[0] || ''),
        text: String(row[1] || ''),
        timestamp: row[2] instanceof Date ? row[2].toISOString() : String(row[2] || '')
      }));

    return output_(callback, { messages: messages });
  } catch (error) {
    return output_(callback, { error: String(error) });
  }
}

function doPost(e) {
  try {
    const message = JSON.parse(e.postData.contents);
    const user = String(message.user || '').trim();
    const text = String(message.text || '').trim();

    if (!user || !text) {
      throw new Error('Both user and text are required.');
    }

    const sheet = getMessagesSheet_();
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      sheet.appendRow([user, text, new Date()]);
    } finally {
      lock.releaseLock();
    }

    return ContentService
      .createTextOutput(JSON.stringify({ success: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (error) {
    return ContentService
      .createTextOutput(JSON.stringify({ error: String(error) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function getMessagesSheet_() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    if (!spreadsheet) {
      throw new Error('Create this script from the Google Sheet using Extensions > Apps Script.');
    }

    let sheet = spreadsheet.getSheetByName(SHEET_NAME);
    if (!sheet) {
      sheet = spreadsheet.insertSheet(SHEET_NAME);
    }
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(['user', 'text', 'timestamp']);
    }
    return sheet;
  } finally {
    lock.releaseLock();
  }
}

function output_(callback, data) {
  const json = JSON.stringify(data);
  if (callback) {
    if (!/^[A-Za-z_$][0-9A-Za-z_$]*$/.test(callback)) {
      return ContentService
        .createTextOutput(JSON.stringify({ error: 'Invalid callback parameter.' }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    return ContentService
      .createTextOutput(callback + '(' + json + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }

  return ContentService
    .createTextOutput(json)
    .setMimeType(ContentService.MimeType.JSON);
}
