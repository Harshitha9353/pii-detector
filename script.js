let originalEntities = [];
let maskedEntities = [];

let originalTextGlobal = "";
let maskedTextGlobal = "";

// Clear on reload
window.addEventListener("load", function () {
    resetAll();
});


// ✅ FILE UPLOAD — TXT ONLY (UPDATED PART)
document.getElementById("fileInput").addEventListener("change", async function(event) {
    const file = event.target.files[0];
    if (!file) return;

    const fileName = file.name.toLowerCase();

    // ✅ TEXT FILES
    if (file.type === "text/plain" || fileName.endsWith(".txt")) {
        const reader = new FileReader();
        reader.onload = e => document.getElementById("inputText").value = e.target.result;
        reader.readAsText(file);
    }

    // ✅ PDF FILES
    else if (file.type === "application/pdf" || fileName.endsWith(".pdf")) {
        const reader = new FileReader();
        reader.onload = async function () {
            const typedarray = new Uint8Array(this.result);
            const pdf = await pdfjsLib.getDocument(typedarray).promise;

            let fullText = "";
            for (let i = 1; i <= pdf.numPages; i++) {
                const page = await pdf.getPage(i);
                const content = await page.getTextContent();
                const strings = content.items.map(item => item.str).join(" ");
                fullText += strings + "\n";
            }

            document.getElementById("inputText").value = fullText;
        };
        reader.readAsArrayBuffer(file);
    }

    // ✅ OTHER FILE TYPES
    else {
        document.getElementById("inputText").value =
            `File "${file.name}" uploaded successfully.\n\n` +
            `⚠ Text extraction is not supported in the browser for this file type.\n` +
            `Send this file to the backend for processing.`;
    }
});

// 🔍 ANALYZE TEXT
async function analyzeText() {
    const text = document.getElementById("inputText").value.trim();
    if (!text) return alert("Please enter text first!");

    originalTextGlobal = text;

    const response = await fetch("/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text })
    });

    const data = await response.json();
    originalEntities = data.entities || [];

    highlightText(originalTextGlobal, originalEntities);
    populateTable(originalTextGlobal, originalEntities);
}

// 🖍 Highlight detected entities
function highlightText(text, entities) {
    let result = "";
    let lastIndex = 0;

    const sorted = [...entities].sort((a, b) => a.start - b.start);

    sorted.forEach(e => {
        result += text.substring(lastIndex, e.start);
        result += `<mark>${text.substring(e.start, e.end)}</mark>`;
        lastIndex = e.end;
    });

    result += text.substring(lastIndex);
    document.getElementById("outputText").innerHTML = result;
}

// 📋 Populate results table
function populateTable(text, entities) {
    const tableBody = document.getElementById("resultBody");
    tableBody.innerHTML = "";

    entities.forEach(e => {
        const value = text.substring(e.start, e.end);
        tableBody.innerHTML += `<tr>
            <td>${e.entity}</td>
            <td>${value}</td>
            <td>${e.start}</td>
            <td>${e.end}</td>
            <td>${e.score.toFixed(2)}</td>
        </tr>`;
    });
}

// 🔒 MASK SENSITIVE DATA
function maskSensitive() {
    if (!originalEntities.length) return alert("Analyze text first!");

    let newText = "";
    let lastIndex = 0;
    maskedEntities = [];

    const sorted = [...originalEntities].sort((a, b) => a.start - b.start);

    sorted.forEach(e => {
        newText += originalTextGlobal.substring(lastIndex, e.start);

        const originalValue = originalTextGlobal.substring(e.start, e.end);
        const maskedValue = maskByType(e.entity, originalValue);

        const newStart = newText.length;
        newText += maskedValue;
        const newEnd = newText.length;

        maskedEntities.push({
            entity: e.entity,
            start: newStart,
            end: newEnd,
            score: e.score
        });

        lastIndex = e.end;
    });

    newText += originalTextGlobal.substring(lastIndex);

    maskedTextGlobal = newText;

    document.getElementById("inputText").value = maskedTextGlobal;
    highlightText(maskedTextGlobal, maskedEntities);
    populateTable(maskedTextGlobal, maskedEntities);
}

// 🔓 UNMASK
function unmaskSensitive() {
    document.getElementById("inputText").value = originalTextGlobal;
    highlightText(originalTextGlobal, originalEntities);
    populateTable(originalTextGlobal, originalEntities);
}

// 🎯 MASKING RULES
function maskByType(entity, value) {
    switch(entity) {

        case "AADHAAR_NUMBER":
            return value.replace(/\d/g, "X").slice(0, -4) + value.slice(-4);

        case "PAN_NUMBER":
            return value.slice(0, 5).replace(/[A-Z]/g, "X") + value.slice(5);

        case "PHONE_NUMBER":
            return value.slice(0, 2) + "*".repeat(value.length - 4) + value.slice(-2);

        case "CREDIT_CARD":
            return value.replace(/\d/g, "X").slice(0, -4) + value.slice(-4);

        case "IBAN_CODE":
            return value.slice(0, 4) + "X".repeat(value.length - 8) + value.slice(-4);

        case "EMPLOYEE_ID":
            return "XXX" + value.slice(3);

        case "VOTER_ID":
            return value.slice(0, 3) + "X".repeat(value.length - 6) + value.slice(-3);

        case "PASSPORT_NUMBER":
            return value.slice(0, 1) + "X".repeat(value.length - 3) + value.slice(-2);

        case "DRIVING_LICENSE":
            return value.slice(0, 2) + "X".repeat(value.length - 2);

        case "VEHICLE_REGISTRATION":
            return value.replace(/[A-Z0-9]/g, "X");

        case "EMAIL_ADDRESS":
            const parts = value.split("@");
            if (parts.length === 2) {
                return parts[0][0] + "X".repeat(parts[0].length - 1) + "@" + parts[1];
            }
            return "XXXX@XXXX";

        case "LOCATION":
            return "[ADDRESS]";

        case "PERSON":
            return value;

        default:
            return "█".repeat(value.length);
    }
}

// 🔄 RESET
function resetAll() {
    document.getElementById("inputText").value = "";
    document.getElementById("outputText").innerHTML = "";
    document.getElementById("resultBody").innerHTML = "";
    document.getElementById("fileInput").value = "";
    originalEntities = [];
    maskedEntities = [];
    originalTextGlobal = "";
    maskedTextGlobal = "";
}

// ⬇ Download JSON
function downloadJSON() {
    if (!maskedEntities.length && !originalEntities.length)
        return alert("No results to download!");

    const dataToDownload = maskedEntities.length ? maskedEntities : originalEntities;

    const blob = new Blob(
        [JSON.stringify({ entities: dataToDownload }, null, 2)],
        { type: "application/json" }
    );

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "pii_results.json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}
