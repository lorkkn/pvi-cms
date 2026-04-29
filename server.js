const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const mysql = require("mysql2");
const cors = require("cors");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(express.json());
app.use(cors());

const mongoose = require("mongoose");

mongoose
  .connect("mongodb://127.0.0.1:27017/students_chat")
  .then(() => console.log("Connected to MongoDB"))
  .catch((err) => console.error("MongoDB connection error:", err));

const messageSchema = new mongoose.Schema({
  roomId: String,
  senderId: String,
  senderName: String,
  text: String,
  time: String,
});
const Message = mongoose.model("Message", messageSchema);

const roomSchema = new mongoose.Schema({
  id: String,
  name: String,
  members: [
    {
      id: String,
      name: String,
    },
  ],
});
const Room = mongoose.model("Room", roomSchema);

const db = mysql.createConnection({
  host: "127.0.0.1",
  user: "root",
  password: "",
  database: "students_cms",
});

db.connect((err) => {
  if (err) console.error("DB connection error:", err);
  else console.log("Connected to MySQL");
});

const chatHistory = {};

const rooms = {};

app.post("/login", (req, res) => {
  const { firstName, lastName } = req.body;
  const sql =
    "SELECT id, first_name, last_name, group_name FROM students WHERE first_name = ? AND last_name = ?";

  db.query(sql, [firstName, lastName], (err, results) => {
    if (err)
      return res
        .status(500)
        .json({ success: false, message: "Database error" });
    if (results.length > 0)
      return res.json({ success: true, user: results[0] });
    return res
      .status(401)
      .json({
        success: false,
        message: "Student not found. Check your name and surname.",
      });
  });
});

app.get("/messages/:roomId", async (req, res) => {
  const { roomId } = req.params;
  try {
    const messages = await Message.find({ roomId });
    res.json({ success: true, messages });
  } catch (err) {
    res.status(500).json({ success: false, message: "DB Error" });
  }
});

app.delete("/messages/:roomId", async (req, res) => {
  const { roomId } = req.params;
  try {
    await Message.deleteMany({ roomId });
    io.emit("messages_cleared", roomId);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: "DB Error" });
  }
});

app.get("/recent-messages/:userId", async (req, res) => {
  const { userId } = req.params;

  try {
    const userRooms = await Room.find({ "members.id": userId });
    const roomIds = userRooms.map((r) => r.id);
    const roomNameMap = {};
    userRooms.forEach((r) => { roomNameMap[r.id] = r.name; });

    const privateMsgs = await Message.find({
      roomId: { $regex: `private_.*${userId}` },
      senderId: { $ne: userId },
    }).distinct("roomId");

    privateMsgs.forEach((roomId) => {
      if (!roomIds.includes(roomId)) roomIds.push(roomId);
    });

    const results = await Promise.all(
      roomIds.map((roomId) =>
        Message.findOne({ roomId, senderId: { $ne: userId } })
          .sort({ _id: -1 }) 
      )
    );

    const messages = results
      .filter(Boolean) 
      .slice(0, 3)
      .map((msg) => ({
        ...msg.toObject(),
        roomName: roomNameMap[msg.roomId] || msg.senderName,
      }));

    res.json({ success: true, messages });
  } catch (err) {
    res.status(500).json({ success: false, message: "DB Error" });
  }
});

app.get("/rooms", async (req, res) => {
  try {
    const allRooms = await Room.find({});
    res.json({ success: true, rooms: allRooms });
  } catch (err) {
    res.status(500).json({ success: false, message: "DB Error" });
  }
});

app.delete("/rooms/:roomId", async (req, res) => {
  const { roomId } = req.params;
  try {
    await Message.deleteMany({ roomId });
    await Room.deleteOne({ id: roomId });
    io.emit("room_deleted", roomId);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: "DB Error" });
  }
});

io.on("connection", (socket) => {
  socket.on("join_room", (roomId) => {
    if (!roomId) return;
    Array.from(socket.rooms).forEach((r) => {
      if (r !== socket.id) socket.leave(r);
    });
    socket.join(roomId);
  });

  socket.on("create_room", async ({ name, creator }) => {
    const roomId = "room_" + Date.now();
    const newRoom = new Room({
      id: roomId,
      name,
      members: [creator],
    });
    await newRoom.save();
    io.emit("room_created", newRoom);
  });

  socket.on("add_user", async ({ roomId, user }) => {
    try {
      const room = await Room.findOne({ id: roomId });
      if (!room) return;

      const alreadyMember = room.members.some(
        (m) => String(m.id) === String(user.id),
      );
      if (!alreadyMember) {
        room.members.push(user);
        await room.save();
        io.emit("room_sync", room);
      }
    } catch (err) {
      console.error(err);
    }
  });

  socket.on("send_message", async ({ user, text, roomId }) => {
    const messageData = {
      senderId: user.id,
      senderName: `${user.first_name} ${user.last_name}`,
      text,
      roomId,
      time: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };

    const newMessage = new Message(messageData);
    try {
      await newMessage.save();
      io.to(roomId).emit("receive_message", messageData);
    } catch (err) {
      console.error("Save error:", err);
    }
  });
});

server.listen(3000, () => console.log("Server running on port 3000"));