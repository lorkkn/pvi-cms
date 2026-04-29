/*if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("./sw.js")
      .catch((err) => console.error("Помилка Service Worker:", err));
  });
}*/

document.addEventListener("DOMContentLoaded", () => {
  const storedUser = sessionStorage.getItem("chat_user");
  if (!storedUser) {
    window.location.href = "login.html";
    return;
  }
  const currentUser = JSON.parse(storedUser);

  function sendHeartbeat() {
    fetch("http://localhost:3000/heartbeat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: currentUser.id }),
    });
  }

  sendHeartbeat();
  setInterval(sendHeartbeat, 10000);

  async function loadNotifications() {
    try {
      const res = await fetch(`http://localhost:3000/recent-messages/${currentUser.id}`);
      const result = await res.json();
      const list = document.getElementById("notifications-list");
      if (!list) return;

      if (!result.success || result.messages.length === 0) {
        list.innerHTML = '<div class="message"><div class="message-left"><p>No messages</p></div></div>';
        return;
      }

      list.innerHTML = result.messages.map((msg) => `
        <a href="chat/chat.html" class="notif-item">
          <div class="notif-left">
            <img class="notif-avatar" src="pfp.png" />
            <p class="notif-name">${msg.roomName}</p>
          </div>
          <p class="notif-text">${msg.text}</p>
        </a>
      `).join("");
    } catch (err) {
      console.error("Помилка завантаження сповіщень:", err);
    }
  }

  loadNotifications();

  const headerName = document.querySelector(".dropdown1>p");
  if (headerName)
    headerName.innerText = `${currentUser.first_name} ${currentUser.last_name}`;

  document.getElementById("logout-btn").onclick = () => {
    sessionStorage.removeItem("chat_user");
    window.location.href = "login.html";
  };

  let studentsDB = [];
  let currentPage = 1;
  const itemsPerPage = 4;

  const plusBtn = document.querySelector(".plus");
  const table = document.querySelector("table");

  const modal = document.getElementById("deleteModal");
  const message = document.getElementById("deleteMessage");
  const confirmBtn = document.getElementById("confirmDelete");
  const cancelBtn = document.getElementById("cancelDelete");
  const cancelBtnCross = document.getElementById("cancelDeleteCross");

  let idToDelete = null;
  let isBulkDelete = false;

  const studentModal = document.getElementById("studentModal");
  const studentForm = document.getElementById("studentForm");
  const studentModalTitle = document.getElementById("studentModalTitle");
  const saveStudentBtn = document.getElementById("saveStudentBtn");
  const closeStudentModalBtn = document.getElementById("closeStudentModalBtn");
  const closeStudentModalCross = document.getElementById(
    "closeStudentModalCross",
  );

  async function loadStudentsFromServer() {
    try {
      const response = await fetch("api.php");
      const result = await response.json();

      console.log("GET /api.php (Отримання списку):", result);

      if (result.status) {
        studentsDB = result.data;
        renderTable();
      } else {
        alert("Помилка завантаження: " + result.error.message);
      }
    } catch (error) {
      alert("Помилка з'єднання з сервером");
    }
  }

  loadStudentsFromServer();

  function renderTable() {
    const totalPages = Math.ceil(studentsDB.length / itemsPerPage) || 1;
    if (currentPage > totalPages) currentPage = totalPages;

    while (table.rows.length > 1) {
      table.deleteRow(1);
    }

    const selectAllCb = document.getElementById("selectAllCheckbox");
    if (selectAllCb) selectAllCb.checked = false;

    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    const paginatedStudents = studentsDB.slice(startIndex, endIndex);

    for (let i = 0; i < itemsPerPage; i++) {
      const tr = document.createElement("tr");
      const student = paginatedStudents[i];

      if (student) {
        tr.setAttribute("data-id", student.id);
        tr.innerHTML = `
          <td><input type="checkbox" class="row-checkbox" data-id="${student.id}" /></td>
          <td>${student.group}</td>
          <td>${student.firstName} ${student.lastName}</td> 
          <td>${student.gender}</td>
          <td>${student.formattedDate}</td>
          <td><div class="status ${student.isOnline ? 'status_on' : 'status_off'}"></div></td>
          <td>
            <div class="options-container">
              <button class="button pensil"><img src="pencil.png" alt="pencil"></button>
              <button class="button delete">⨯</button>
            </div>
          </td>
        `;
      } else {
        tr.innerHTML = `
          <td><input type="checkbox" disabled /></td>
          <td></td><td></td><td></td><td></td><td></td><td></td>
        `;
      }
      table.appendChild(tr);
    }

    renderPagination(totalPages);
  }

  function renderPagination(totalPages) {
    const navigatorDiv = document.querySelector(".navigator");
    if (!navigatorDiv) return;

    let html = "";
    html += `<div class="button prev-btn" ${currentPage === 1 ? 'style="opacity: 0.5; pointer-events: none;"' : ""}><p>&lt;</p></div>`;

    for (let i = 1; i <= totalPages; i++) {
      const isActive = currentPage === i ? "background-color: #dddddd;" : "";
      html += `<div class="button page-btn" style="${isActive}" data-page="${i}"><p>${i}</p></div>`;
    }

    html += `<div class="button next-btn" ${currentPage === totalPages ? 'style="opacity: 0.5; pointer-events: none;"' : ""}><p>&gt;</p></div>`;

    navigatorDiv.innerHTML = html;

    navigatorDiv.querySelector(".prev-btn").onclick = () => {
      if (currentPage > 1) {
        currentPage--;
        renderTable();
      }
    };
    navigatorDiv.querySelector(".next-btn").onclick = () => {
      if (currentPage < totalPages) {
        currentPage++;
        renderTable();
      }
    };
    navigatorDiv.querySelectorAll(".page-btn").forEach((btn) => {
      btn.onclick = (e) => {
        currentPage = parseInt(e.currentTarget.getAttribute("data-page"));
        renderTable();
      };
    });
  }

  table.addEventListener("change", (e) => {
    if (e.target.id === "selectAllCheckbox") {
      document.querySelectorAll(".row-checkbox").forEach((cb) => {
        cb.checked = !cb.checked;
      });
    }

    const allBoxes = document.querySelectorAll(".row-checkbox");
    const checkedBoxes = document.querySelectorAll(".row-checkbox:checked");

    const selectAllCb = document.getElementById("selectAllCheckbox");
    if (selectAllCb) {
      selectAllCb.checked =
        checkedBoxes.length === allBoxes.length && allBoxes.length > 0;
    }
  });

  function formatName(name) {
    return name
      .trim()
      .toLowerCase()
      .replace(/\s*([\-'])\s*/g, "$1")
      .replace(/\s+/g, " ")
      .replace(/(?:^|[\s-])\p{L}/gu, (char) => char.toUpperCase());
  }

  function validateField(input, regex) {
    return regex.test(input.value.trim());
  }

  function isValidAge(dateString) {
    const dob = new Date(dateString);
    const today = new Date();
    let age = today.getFullYear() - dob.getFullYear();
    return age >= 10 && age <= 100;
  }

  plusBtn.addEventListener("click", () => {
    openStudentModal("add");
  });

  function openStudentModal(mode, studentId = null) {
    studentForm.reset();
    document.getElementById("studentId").value = "";
    document
      .querySelectorAll(".error-glow")
      .forEach((el) => el.classList.remove("error-glow"));

    if (mode === "add") {
      studentModalTitle.textContent = "Add student";
      saveStudentBtn.textContent = "Create";
    } else if (mode === "edit" && studentId) {
      studentModalTitle.textContent = "Edit student";
      saveStudentBtn.textContent = "Save";

      const student = studentsDB.find((s) => s.id === studentId);
      if (!student) return;

      document.getElementById("studentId").value = student.id;
      document.getElementById("studentGroup").value = student.group;
      document.getElementById("studentFirstName").value = student.firstName;
      document.getElementById("studentLastName").value = student.lastName;

      const genderSelect = document.getElementById("studentGender");
      if (
        [...genderSelect.options].some((opt) => opt.value === student.gender)
      ) {
        genderSelect.value = student.gender;
      }
      document.getElementById("studentBirthday").value = student.birthday;
    }
    studentModal.style.display = "block";
  }

  const closeStudentModal = () => {
    studentModal.style.display = "none";
  };
  closeStudentModalBtn.onclick = closeStudentModal;
  closeStudentModalCross.onclick = closeStudentModal;

  studentForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const firstNameInput = document.getElementById("studentFirstName");
    const lastNameInput = document.getElementById("studentLastName");
    const dateInput = document.getElementById("studentBirthday");

    firstNameInput.value = formatName(firstNameInput.value);
    lastNameInput.value = formatName(lastNameInput.value);

    const nameRegex = /^[A-Za-zА-Яа-яІіЇїЄєҐґ'\-\s]+$/;
    let isValid = true;

    if (!validateField(firstNameInput, nameRegex)) {
      firstNameInput.classList.add("error-glow");
      isValid = false;
    } else {
      firstNameInput.classList.remove("error-glow");
    }

    if (!validateField(lastNameInput, nameRegex)) {
      lastNameInput.classList.add("error-glow");
      isValid = false;
    } else {
      lastNameInput.classList.remove("error-glow");
    }

    if (!isValidAge(dateInput.value)) {
      dateInput.classList.add("error-glow");
      isValid = false;
    } else {
      dateInput.classList.remove("error-glow");
    }

    if (!isValid) return;

    const formData = new FormData(studentForm);
    const studentDataObj = Object.fromEntries(formData.entries());
    const rowId = studentDataObj.id;

    try {
      let fetchUrl = "api.php";
      let fetchMethod = "POST";

      if (rowId && rowId !== "") {
        fetchUrl = `api.php?id=${rowId}`;
        fetchMethod = "PUT";
      }

      const response = await fetch(fetchUrl, {
        method: fetchMethod,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(studentDataObj),
      });

      const result = await response.json();

      console.log(`${fetchMethod} ${fetchUrl} (Збереження/Оновлення):`, result);

      if (!result.status) {
        alert(result.error.message);
        return;
      }

      await loadStudentsFromServer();
      closeStudentModal();
    } catch (error) {
      alert("Помилка з'єднання з сервером");
    }
  });

  table.addEventListener("click", (e) => {
    const editBtn = e.target.closest(".pensil");
    if (editBtn) {
      const row = editBtn.closest("tr");
      const rowId = row.getAttribute("data-id");
      if (!rowId) return;
      openStudentModal("edit", rowId);
    }

    const delBtn = e.target.closest(".delete");
    if (delBtn) {
      const row = delBtn.closest("tr");
      const rowId = row.getAttribute("data-id");
      if (!rowId) return;

      const rowCheckbox = row.querySelector(".row-checkbox");
      if (rowCheckbox && !rowCheckbox.checked) {
        rowCheckbox.checked = true;
      }

      const checkedBoxes = document.querySelectorAll(".row-checkbox:checked");

      if (checkedBoxes.length > 1) {
        isBulkDelete = true;
        message.textContent = `Are you sure you want to delete ${checkedBoxes.length} selected students?`;
      } else {
        isBulkDelete = false;
        idToDelete = rowId;
        const student = studentsDB.find((s) => s.id === rowId);
        const studentName = student
          ? `${student.firstName} ${student.lastName}`
          : "цього студента";

        message.textContent = `Are you sure you want to delete ${studentName}?`;
      }

      modal.style.display = "block";
    }
  });

  confirmBtn.onclick = async () => {
    if (isBulkDelete) {
      const checkedBoxes = document.querySelectorAll(".row-checkbox:checked");
      const idsToDelete = Array.from(checkedBoxes).map((cb) =>
        cb.getAttribute("data-id"),
      );

      try {
        for (const id of idsToDelete) {
          const response = await fetch(`api.php?id=${id}`, {
            method: "DELETE",
          });
          const result = await response.json();

          console.log(`DELETE /api.php?id=${id} (Масове видалення):`, result);
        }

        await loadStudentsFromServer();
      } catch (error) {
        alert("Помилка під час масового видалення.");
      }
    } else if (idToDelete) {
      try {
        const response = await fetch(`api.php?id=${idToDelete}`, {
          method: "DELETE",
        });
        const result = await response.json();

        console.log(
          `DELETE /api.php?id=${idToDelete} (Одиночне видалення):`,
          result,
        );

        if (result.status) {
          await loadStudentsFromServer();
        } else {
          alert("Помилка видалення: " + result.error.message);
        }
      } catch (error) {
        alert("Не вдалося з'єднатися з сервером.");
      }
    }

    modal.style.display = "none";
    idToDelete = null;
    isBulkDelete = false;
  };

  cancelBtn.onclick = () => {
    modal.style.display = "none";
    idToDelete = null;
    isBulkDelete = false;
  };
  cancelBtnCross.onclick = () => {
    modal.style.display = "none";
    idToDelete = null;
    isBulkDelete = false;
  };
});