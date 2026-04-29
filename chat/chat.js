document.addEventListener("DOMContentLoaded", async () => {
  const storedUser = sessionStorage.getItem("chat_user");
  if (!storedUser) {
    window.location.href = "../login.html";
    return;
  }
  const currentUser = JSON.parse(storedUser);

  const headerName = document.querySelector(".dropdown1>p");
  if (headerName)
    headerName.innerText = `${currentUser.first_name} ${currentUser.last_name}`;

  document.getElementById("logout-btn").onclick = () => {
    sessionStorage.removeItem("chat_user");
    window.location.href = "../login.html";
  };

  const socket = io("http://localhost:3000");

  socket.on("connect", () => {
    socket.emit("register_user", currentUser.id);
  });

  setInterval(() => {
    fetch("http://localhost:3000/heartbeat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: currentUser.id }),
    });
  }, 10000);
  let studentsDB = [];
  let allRooms = [];
  let currentRoom = null;

  const roomsListDiv = document.getElementById("rooms-list");
  const roomTitleDiv = document.getElementById("current-room-title");
  const membersListDiv = document.getElementById("members-list");
  const messagesContainer = document.getElementById("messages-container");
  const messageInput = document.getElementById("chat-input");

  async function initChat() {
    const res = await fetch("../api.php");
    const data = await res.json();
    if (!data.status) return;
    studentsDB = data.data;

    data.data.forEach((st) => {
      if (String(st.id) === String(currentUser.id)) return;

      const roomId = `private_${Math.min(currentUser.id, st.id)}_${Math.max(currentUser.id, st.id)}`;
      allRooms.push({
        id: roomId,
        name: `${st.firstName} ${st.lastName}`,
        isPrivate: true,
        members: [
          {
            id: currentUser.id,
            name: `${currentUser.first_name} ${currentUser.last_name}`,
          },
          { id: st.id, name: `${st.firstName} ${st.lastName}` },
        ],
      });
    });

    const roomsRes = await fetch("http://localhost:3000/rooms");
    const roomsData = await roomsRes.json();
    if (roomsData.success) {
      const myGroupRooms = roomsData.rooms.filter((r) =>
        r.members.some((m) => String(m.id) === String(currentUser.id)),
      );
      allRooms = [...allRooms, ...myGroupRooms];
    }

    if (allRooms.length > 0) switchRoom(allRooms[0]);
    renderRooms();
  }

  function renderRooms() {
    roomsListDiv.innerHTML = "";
    allRooms.forEach((room) => {
      const div = document.createElement("div");
      div.className = `lp-room-item ${currentRoom?.id === room.id ? "active" : ""}`;
      div.innerHTML = `
        <img src="../pfp.png">
        <span>${room.name}</span>
        <button class="room-delete-btn" data-id="${room.id}">✕</button>
      `;
      div.onclick = () => switchRoom(room);
      roomsListDiv.appendChild(div);
    });

    roomsListDiv.querySelectorAll(".room-delete-btn").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        deleteRoom(btn.dataset.id);
      };
    });
  }

  async function deleteRoom(roomId) {
    const room = allRooms.find((r) => r.id === roomId);
    if (!room) return;

    if (!confirm(`Видалити повідомлення в "${room.name}"?`)) return;

    if (room.isPrivate) {
      await fetch(`http://localhost:3000/messages/${roomId}`, { method: "DELETE" });
    } else {
      await fetch(`http://localhost:3000/rooms/${roomId}`, { method: "DELETE" });
    }
  }

  socket.on("messages_cleared", (roomId) => {
    if (currentRoom?.id === roomId) {
      messagesContainer.innerHTML = "";
    }
  });

  socket.on("room_deleted", (roomId) => {
    allRooms = allRooms.filter((r) => r.id !== roomId);
    if (currentRoom?.id === roomId) {
      currentRoom = allRooms[0] ?? null;
      if (currentRoom) switchRoom(currentRoom);
      else {
        roomTitleDiv.innerText = "";
        membersListDiv.innerHTML = "";
        messagesContainer.innerHTML = "";
      }
    }
    renderRooms();
  });

  function renderMembers() {
    if (!currentRoom) return;
    membersListDiv.innerHTML = "";

    currentRoom.members.forEach((m) => {
      const img = document.createElement("img");
      img.src = "../pfp.png";
      img.className = "member-avatar";
      img.title = m.name;
      membersListDiv.appendChild(img);
    });

    if (!currentRoom.isPrivate) {
      const plusBtn = document.createElement("div");
      plusBtn.className = "add-member-btn";
      plusBtn.innerText = "+";
      plusBtn.onclick = openInviteModal;
      membersListDiv.appendChild(plusBtn);
    }
  }

  const inviteModal = document.getElementById("inviteModal");
  const inviteStudentsList = document.getElementById("invite-students-list");

  function openInviteModal() {
    const existingIds = currentRoom.members.map((m) => String(m.id));

    const uninvited = studentsDB.filter(
      (st) => !existingIds.includes(String(st.id)),
    );

    inviteStudentsList.innerHTML =
      uninvited.length === 0
        ? '<p style="text-align:center; color:#777;">All students are already here!</p>'
        : "";

    uninvited.forEach((st) => {
      const div = document.createElement("div");
      div.className = "invite-item";
      div.innerHTML = `<img src="../pfp.png"> <span>${st.firstName} ${st.lastName}</span>`;
      div.onclick = () => {
        socket.emit("add_user", {
          roomId: currentRoom.id,
          user: { id: st.id, name: `${st.firstName} ${st.lastName}` },
        });
        inviteModal.style.display = "none";
      };
      inviteStudentsList.appendChild(div);
    });

    inviteModal.style.display = "block";
  }

  document.getElementById("closeInviteModalCross").onclick = () =>
    (inviteModal.style.display = "none");

  socket.on("room_sync", (room) => {
    if (!room.members.some((m) => String(m.id) === String(currentUser.id)))
      return;

    const idx = allRooms.findIndex((r) => r.id === room.id);
    if (idx > -1) allRooms[idx] = room;
    else allRooms.push(room);

    if (currentRoom?.id === room.id) {
      currentRoom = room;
      renderMembers();
    }
    renderRooms();
  });

  async function switchRoom(room) {
    currentRoom = room;
    roomTitleDiv.innerText = room.name;
    messagesContainer.innerHTML = "";

    renderRooms();
    renderMembers();

    socket.emit("join_room", room.id);

    const res = await fetch(`http://localhost:3000/messages/${room.id}`);
    const result = await res.json();
    if (result.success) result.messages.forEach(appendMessage);
  }

  function appendMessage(msg) {
    const isMe = String(msg.senderId) === String(currentUser.id);
    const div = document.createElement("div");
    div.className = isMe ? "msg-me" : "msg-them";
    div.innerHTML = `
      <div class="msg-avatar-col">
        <img src="../pfp.png">
        <span>${isMe ? "Me" : msg.senderName}</span>
      </div>
      <div class="${isMe ? "bubble-me" : "bubble-them"}">${msg.text}</div>
    `;
    messagesContainer.appendChild(div);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
  }

  document.getElementById("new-room-btn").onclick = () => {
    const name = prompt("New chat room name:");
    if (!name?.trim()) return;
    socket.emit("create_room", {
      name: name.trim(),
      creator: {
        id: currentUser.id,
        name: `${currentUser.first_name} ${currentUser.last_name}`,
      },
    });
  };

  socket.on("room_created", (room) => {
    if (!room.members.some((m) => String(m.id) === String(currentUser.id)))
      return;
    allRooms.push(room);
    renderRooms();
  });

  document.getElementById("send-btn").onclick = sendMessage;
  messageInput.onkeypress = (e) => {
    if (e.key === "Enter") sendMessage();
  };

  function sendMessage() {
    const text = messageInput.value.trim();
    if (!text || !currentRoom) return;
    socket.emit("send_message", {
      user: currentUser,
      text,
      roomId: currentRoom.id,
    });
    messageInput.value = "";
  }

  socket.on("receive_message", (msg) => {
    if (currentRoom && msg.roomId === currentRoom.id) appendMessage(msg);
  });

  initChat();
});