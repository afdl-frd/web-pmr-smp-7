/**
 * SIAMO PMR - BACKEND UTAMA & KUIS TERPADU (Code.gs)
 */

const SPREADSHEET_ID = "1e4zbVkN-sTRS2727p95Lxyt0mSHtD8CCI30eW0LqoTE";

function getSpreadsheet() {
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}

function doGet(e) {
  const action = e && e.parameter ? String(e.parameter.action || "") : "";
  let result = {};

  try {
    const ss = getSpreadsheet();

    if (action === "getPublicData") {
      result = {
        status: "success",
        hero: getConfigData(ss, "Config_Hero"),
        schedule: getConfigData(ss, "Config_Schedule"),
        links: getConfigData(ss, "Config_Links"),
        stats: getConfigData(ss, "Config_Stats"),
        contacts: getTableData(ss, "Contacts"),
        docs: getTableData(ss, "Documentation"),
        activities: getTableData(ss, "Activities"),
        books: getTableData(ss, "Books"),
        members: getApprovedMembers(ss)
      };
    } else if (action === "getAllMembers") {
      result = getTableData(ss, "Members");
    } else if (action === "getActivities") {
      result = getTableData(ss, "Activities");
    } else if (action === "getBooks") {
      result = getTableData(ss, "Books");
    } else if (action === "getQuizList") {
      result = typeof getQuizListApi === "function" ? getQuizListApi(ss) : [];
    } else if (action === "getQuizDetail") {
      result = typeof getQuizDetailApi === "function" ? getQuizDetailApi(ss, e.parameter.quizId) : {};
    } else if (action === "getQuizSubmissions") {
      result = typeof getQuizSubmissionsApi === "function" ? getQuizSubmissionsApi(ss, e.parameter.quizId) : [];
    } else if (action === "getRoomStatus") {
      result = typeof getRoomStatusApi === "function" ? getRoomStatusApi(ss, e.parameter.quizId) : {};
    } else {
      result = { status: "success", message: "API SIAMO PMR Running." };
    }
  } catch (error) {
    result = { status: "error", message: error.toString() };
  }

  return ContentService.createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  let result = {};
  try {
    const rawContents = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    const data = JSON.parse(rawContents);
    const action = data.action;
    const ss = getSpreadsheet();

    if (action === "register") {
      result = registerMember(ss, data);
    } else if (action === "updateMemberStatus") {
      result = updateMemberStatus(ss, data.id, data.status);
    } else if (action === "updateMemberDetails") {
      result = updateMemberDetails(ss, data);
    } else if (action === "updateMemberProfile") {
      result = updateMemberProfile(ss, data);
    } else if (action === "deleteMember") {
      result = deleteTableRow(ss, "Members", data.id);
    } else if (action === "saveHero") {
      result = saveConfigData(ss, "Config_Hero", { title: data.title || "", desc: data.desc || "" });
    } else if (action === "saveSchedule") {
      result = saveConfigData(ss, "Config_Schedule", { time: data.time || "", loc: data.loc || "" });
    } else if (action === "saveStats") {
      result = saveConfigData(ss, "Config_Stats", { totalMembers: data.totalMembers || "", currentBatch: data.currentBatch || "" });
    } else if (action === "saveContacts") {
      result = saveContactsList(ss, data.contacts);
    } else if (action === "addActivity") {
      result = addTableRow(ss, "Activities", [Date.now(), data.title, data.date, data.desc, data.quota, data.type, ""]);
    } else if (action === "deleteActivity") {
      result = deleteTableRow(ss, "Activities", data.id);
    } else if (action === "registerActivity") {
      result = registerActivityParticipant(ss, data.activityId, data.memberName);
    } else if (action === "addBook") {
      result = addTableRow(ss, "Books", [Date.now(), data.title, data.category, data.url]);
    } else if (action === "deleteBook") {
      result = deleteTableRow(ss, "Books", data.id);
    } else if (action === "createQuiz") {
      result = typeof createQuizApi === "function" ? createQuizApi(ss, data) : { status: "error", message: "Quiz API tidak ditemukan." };
    } else if (action === "joinQuizRoom") {
      result = typeof joinQuizRoomApi === "function" ? joinQuizRoomApi(ss, data) : { status: "error", message: "Quiz API tidak ditemukan." };
    } else if (action === "startQuizRoom") {
      result = typeof startQuizRoomApi === "function" ? startQuizRoomApi(ss, data.quizId || data.id) : { status: "error", message: "Quiz API tidak ditemukan." };
    } else if (action === "finishQuizRoom") {
      result = typeof finishQuizRoomApi === "function" ? finishQuizRoomApi(ss, data.quizId || data.id) : { status: "error", message: "Quiz API tidak ditemukan." };
    } else if (action === "deleteQuizRoom") {
      result = typeof deleteQuizRoomApi === "function" ? deleteQuizRoomApi(ss, data.quizId || data.id) : { status: "error", message: "Quiz API tidak ditemukan." };
    } else if (action === "checkStudentExamAccess") {
      result = typeof checkStudentExamAccessApi === "function" ? checkStudentExamAccessApi(ss, data) : { status: "error", message: "Quiz API tidak ditemukan." };
    } else if (action === "submitQuizResult") {
      result = typeof submitQuizResultApi === "function" ? submitQuizResultApi(ss, data) : { status: "error", message: "Quiz API tidak ditemukan." };
    } else {
      result = { status: "error", message: "Aksi tidak dikenali." };
    }
  } catch (error) {
    result = { status: "error", message: error.toString() };
  }

  return ContentService.createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

// --- HELPER FUNCTIONS ---
function getOrCreateSheet(ss, sheetName) {
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) sheet = ss.insertSheet(sheetName);
  return sheet;
}

function ensureMemberHeaders(sheet) {
  const requiredHeaders = [
    "id", "nama", "email", "password", "nik", "tempatLahir", "tglLahir",
    "sekolah", "angkatan", "kelas", "subKelas", "jabatan", "tingkatan", "namaOrtu", "noOrtu",
    "foto", "status", "hadir", "izin", "alpha", "skorKuis", "skorGame", "skorLain"
  ];
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(requiredHeaders);
    return requiredHeaders;
  }
  const currentHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  requiredHeaders.forEach(h => {
    if (!currentHeaders.includes(h)) {
      currentHeaders.push(h);
      sheet.getRange(1, currentHeaders.length).setValue(h);
    }
  });
  return currentHeaders;
}

function getConfigData(ss, sheetName) {
  const sheet = getOrCreateSheet(ss, sheetName);
  const rows = sheet.getDataRange().getValues();
  let data = {};
  for (let i = 0; i < rows.length; i++) {
    if (rows[i][0]) data[String(rows[i][0]).trim()] = rows[i][1];
  }
  return data;
}

function saveConfigData(ss, sheetName, dataObj) {
  const sheet = getOrCreateSheet(ss, sheetName);
  sheet.clear();
  let rows = [];
  for (let key in dataObj) rows.push([key, dataObj[key]]);
  if (rows.length > 0) sheet.getRange(1, 1, rows.length, 2).setValues(rows);
  SpreadsheetApp.flush();
  return { status: "success" };
}

function saveContactsList(ss, contacts) {
  const sheet = getOrCreateSheet(ss, "Contacts");
  sheet.clear();
  sheet.appendRow(["nama", "jabatan", "wa"]);
  if (Array.isArray(contacts) && contacts.length > 0) {
    const rows = contacts
      .map(c => ({
        nama: String(c.nama || "").trim(),
        jabatan: String(c.jabatan || "").trim(),
        wa: String(c.wa || "").replace(/\D/g, "")
      }))
      .filter(c => c.nama && c.wa)
      .map(c => [c.nama, c.jabatan, c.wa]);

    if (rows.length > 0) {
      sheet.getRange(2, 1, rows.length, 3).setValues(rows);
    }
  }
  SpreadsheetApp.flush();
  return { status: "success" };
}

function getTableData(ss, sheetName) {
  const sheet = getOrCreateSheet(ss, sheetName);
  if (sheetName === "Members") ensureMemberHeaders(sheet);
  const rows = sheet.getDataRange().getValues();
  if (rows.length <= 1) return [];
  const headers = rows[0].map(h => String(h).trim());
  let data = [];
  for (let i = 1; i < rows.length; i++) {
    let obj = {};
    for (let j = 0; j < headers.length; j++) {
      obj[headers[j]] = rows[i][j];
    }
    data.push(obj);
  }
  return data;
}

function addTableRow(ss, sheetName, values) {
  const sheet = getOrCreateSheet(ss, sheetName);
  sheet.appendRow(values);
  SpreadsheetApp.flush();
  return { status: "success" };
}

function deleteTableRow(ss, sheetName, id) {
  const sheet = getOrCreateSheet(ss, sheetName);
  const rows = sheet.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]).trim() === String(id).trim()) {
      sheet.deleteRow(i + 1);
      SpreadsheetApp.flush();
      return { status: "success" };
    }
  }
  return { status: "error", message: "Data tidak ditemukan." };
}

function getApprovedMembers(ss) {
  return getTableData(ss, "Members").filter(m => String(m.status).trim().toUpperCase() === "APPROVED");
}

function registerMember(ss, data) {
  const sheet = getOrCreateSheet(ss, "Members");
  const headers = ensureMemberHeaders(sheet);
  const id = Date.now();
  const rowMap = {
    id: id,
    nama: data.nama || "",
    email: data.email || "",
    password: data.password || "",
    nik: data.nik || "",
    tempatLahir: data.tempatLahir || "",
    tglLahir: data.tglLahir || "",
    sekolah: data.sekolah || "SMPN 7 Pontianak",
    angkatan: data.angkatan || "",
    kelas: data.kelas || "7",
    subKelas: data.subKelas || "A",
    jabatan: "Anggota",
    tingkatan: data.tingkatan || "Mula",
    namaOrtu: data.namaOrtu || "",
    noOrtu: data.noOrtu || "",
    foto: data.foto || "",
    status: "PENDING",
    hadir: 0,
    izin: 0,
    alpha: 0,
    skorKuis: 0,
    skorGame: 0,
    skorLain: 0
  };
  sheet.appendRow(headers.map(h => rowMap[h] !== undefined ? rowMap[h] : ""));
  SpreadsheetApp.flush();
  return { status: "success", message: "Pendaftaran berhasil." };
}

function updateMemberStatus(ss, id, newStatus) {
  const sheet = getOrCreateSheet(ss, "Members");
  const headers = ensureMemberHeaders(sheet);
  const rows = sheet.getDataRange().getValues();
  const idCol = headers.indexOf("id") + 1;
  const statusCol = headers.indexOf("status") + 1;

  for (let i = 2; i <= rows.length; i++) {
    if (String(sheet.getRange(i, idCol).getValue()).trim() === String(id).trim()) {
      sheet.getRange(i, statusCol).setValue(String(newStatus).trim().toUpperCase());
      SpreadsheetApp.flush();
      return { status: "success" };
    }
  }
  return { status: "error", message: "Member tidak ditemukan." };
}

function updateMemberDetails(ss, data) {
  const sheet = getOrCreateSheet(ss, "Members");
  const headers = ensureMemberHeaders(sheet);
  const rows = sheet.getDataRange().getValues();
  const idCol = headers.indexOf("id") + 1;

  for (let i = 2; i <= rows.length; i++) {
    if (String(sheet.getRange(i, idCol).getValue()).trim() === String(data.id).trim()) {
      if (data.status !== undefined) sheet.getRange(i, headers.indexOf("status") + 1).setValue(String(data.status).trim().toUpperCase());
      if (data.jabatan !== undefined) sheet.getRange(i, headers.indexOf("jabatan") + 1).setValue(data.jabatan);
      if (data.tingkatan !== undefined) sheet.getRange(i, headers.indexOf("tingkatan") + 1).setValue(data.tingkatan);
      if (data.kelas !== undefined) sheet.getRange(i, headers.indexOf("kelas") + 1).setValue(data.kelas);
      if (data.subKelas !== undefined) sheet.getRange(i, headers.indexOf("subKelas") + 1).setValue(data.subKelas);
      if (data.angkatan !== undefined) sheet.getRange(i, headers.indexOf("angkatan") + 1).setValue(data.angkatan);
      if (data.hadir !== undefined) sheet.getRange(i, headers.indexOf("hadir") + 1).setValue(Number(data.hadir) || 0);
      if (data.izin !== undefined) sheet.getRange(i, headers.indexOf("izin") + 1).setValue(Number(data.izin) || 0);
      if (data.alpha !== undefined) sheet.getRange(i, headers.indexOf("alpha") + 1).setValue(Number(data.alpha) || 0);
      if (data.skorLain !== undefined) sheet.getRange(i, headers.indexOf("skorLain") + 1).setValue(Number(data.skorLain) || 0);
      if (data.foto !== undefined) sheet.getRange(i, headers.indexOf("foto") + 1).setValue(data.foto);
      SpreadsheetApp.flush();
      return { status: "success" };
    }
  }
  return { status: "error", message: "Member tidak ditemukan." };
}

function updateMemberProfile(ss, data) {
  const sheet = getOrCreateSheet(ss, "Members");
  const headers = ensureMemberHeaders(sheet);
  const rows = sheet.getDataRange().getValues();
  const idCol = headers.indexOf("id") + 1;
  const emailCol = headers.indexOf("email") + 1;

  for (let i = 2; i <= rows.length; i++) {
    const rowId = String(sheet.getRange(i, idCol).getValue()).trim();
    const rowEmail = String(sheet.getRange(i, emailCol).getValue()).trim().toLowerCase();
    const matchId = data.id && rowId === String(data.id).trim();
    const matchEmail = data.email && rowEmail === String(data.email).trim().toLowerCase();

    if (matchId || matchEmail) {
      const editableFields = [
        "nama", "nik", "tempatLahir", "tglLahir",
        "sekolah", "angkatan", "kelas", "subKelas",
        "tingkatan", "namaOrtu", "noOrtu", "foto"
      ];

      editableFields.forEach(field => {
        if (data[field] !== undefined) {
          const colIdx = headers.indexOf(field);
          if (colIdx !== -1) {
            sheet.getRange(i, colIdx + 1).setValue(data[field]);
          }
        }
      });

      SpreadsheetApp.flush();
      return { status: "success", message: "Profil berhasil disimpan ke database." };
    }
  }

  return { status: "error", message: "Data anggota tidak ditemukan." };
}

function registerActivityParticipant(ss, activityId, memberName) {
  const sheet = getOrCreateSheet(ss, "Activities");
  const rows = sheet.getDataRange().getValues();
  const headers = rows[0];
  for (let i = 2; i <= rows.length; i++) {
    if (String(sheet.getRange(i, headers.indexOf("id") + 1).getValue()).trim() === String(activityId).trim()) {
      let partsStr = String(sheet.getRange(i, headers.indexOf("participants") + 1).getValue() || "");
      let parts = partsStr ? partsStr.split(",").filter(Boolean) : [];
      if (parts.includes(memberName)) return { status: "error", message: "Sudah terdaftar." };
      parts.push(memberName);
      sheet.getRange(i, headers.indexOf("participants") + 1).setValue(parts.join(","));
      SpreadsheetApp.flush();
      return { status: "success", message: "Berhasil mendaftar!" };
    }
  }
  return { status: "error", message: "Kegiatan tidak ditemukan." };
}