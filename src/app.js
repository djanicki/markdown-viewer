(function () {
             // Feature flag: set to true to re-enable drag-and-drop file loading
             const FEATURE_FLAG_DRAG_AND_DROP = false;

             const dropzone = document.getElementById("dropzone");
             const content = document.getElementById("content");
             const header = document.getElementById("header");
             const filenameEl = document.getElementById("filename");
             const fileInput = document.getElementById("file-input");
             const openBtn = document.getElementById("open-btn");
             const licenseDialog = document.getElementById("license-dialog");
             const licenseText = document.getElementById("license-text");
             const licenseClose = document.getElementById("license-close");

             function showContent(text, name) {
                 dropzone.style.display = "none";
                 header.classList.add("visible");
                 content.classList.add("visible");
                 filenameEl.textContent = name || "Document";
                 content.innerHTML = window.parseMarkdown(text);
              }

             function readFile(file) {
                 if (!file) return;
                 const reader = new FileReader();
                 reader.onload = function (e) {
                     showContent(e.target.result, file.name);
                  };
                 reader.onerror = function () {
                     alert("Could not read file.");
                 };
                 reader.readAsText(file);
              }

             async function openPendingTauriFile() {
                 const tauri = window.__TAURI__;
                 if (!tauri || !tauri.core || !tauri.core.invoke) return;

                 try {
                     const file = await tauri.core.invoke("open_pending_file");
                     if (file) {
                         showContent(file.text, file.name);
                     }
                  } catch (err) {
                     alert(String(err || "Could not read file."));
                  }
              }

             async function listenForTauriFileOpens() {
                 const tauri = window.__TAURI__;
                 if (!tauri || !tauri.event || !tauri.event.listen) return;

                 await tauri.event.listen("markdown-file-open-requested", function () {
                     openPendingTauriFile();
                  });
              }

             async function showLicense() {
                 const tauri = window.__TAURI__;
                 if (!tauri || !tauri.core || !tauri.core.invoke) return;

                 try {
                     licenseText.textContent = await tauri.core.invoke("get_license_text");
                 } catch (err) {
                     licenseText.textContent = "Could not load the project license.";
                 }
                 licenseDialog.showModal();
              }

             // Drop events
             if (FEATURE_FLAG_DRAG_AND_DROP) {
                 dropzone.addEventListener("dragover", function (e) {
                     e.preventDefault();
                     dropzone.classList.add("dragover");
                  });

                 dropzone.addEventListener("dragleave", function () {
                     dropzone.classList.remove("dragover");
                  });

                 dropzone.addEventListener("drop", function (e) {
                     e.preventDefault();
                     dropzone.classList.remove("dragover");
                     const file = e.dataTransfer.files[0];
                     readFile(file);
                  });
              }

              // Open button
            openBtn.addEventListener("click", function () {
                fileInput.value = "";
                fileInput.click();
            });

            fileInput.addEventListener("change", function () {
                readFile(fileInput.files[0]);
            });

            licenseClose.addEventListener("click", function () {
                licenseDialog.close();
            });

            licenseDialog.addEventListener("click", function (event) {
                if (event.target === licenseDialog) licenseDialog.close();
            });

            (async function () {
                await listenForTauriFileOpens();
                await openPendingTauriFile();
                const tauri = window.__TAURI__;
                if (tauri && tauri.event && tauri.event.listen) {
                    await tauri.event.listen("show-license", showLicense);
                }
            })();

             // Global drag-and-drop (prevent default to allow dropping on page)
             if (FEATURE_FLAG_DRAG_AND_DROP) {
                 document.addEventListener("dragover", function (e) {
                     e.preventDefault();
                  });

                 document.addEventListener("drop", function (e) {
                     e.preventDefault();
                  });
               }
        })();
