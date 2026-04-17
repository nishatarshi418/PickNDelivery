const { Server } = require("socket.io");

// Store user-to-socket mappings (userId -> socketId)
const userSocketMap = new Map();

let io;

function initSocket(server) {
  io = new Server(server, {
    cors: {
      origin: "*", // Change to your frontend URL if needed
      methods: ["GET", "POST"]
    }
  });

  io.on("connection", (socket) => {
    // When a user joins (rider/customer/admin)
    socket.on("joinRoom", ({ userId, userType }) => {
      if (!userId || !userType) {
        return;
      }

      // Store user-to-socket mapping
      userSocketMap.set(userId, socket.id);

      if (userType === "rider") {
        socket.join("riders");
      } else if (userType === "customer") {
        socket.join("customers");
      } else if (userType === "admin") {
        socket.join("admin");
      }
    });

    // When a user leaves (rider/customer/admin)
    socket.on("leaveRoom", ({ userId, userType }) => {
      if (!userId || !userType) {
        return;
      }

      if (userType === "rider") {
        socket.leave("riders");
      } else if (userType === "customer") {
        socket.leave("customers");
      } else if (userType === "admin") {
        socket.leave("admin");
      }

      // Remove user-to-socket mapping
      userSocketMap.delete(userId);
    });

    socket.on("sendToAll", (msg) => {
      io.emit("message", msg);
    });

    socket.on("sendToRiders", (msg) => {
      io.to("riders").emit("riderMessage", msg);
    });

    socket.on("sendToCustomers", (msg) => {
      io.to("customers").emit("customerMessage", msg);
    });

    socket.on("sendToAdmin", (msg) => {
      io.to("admin").emit("adminMessage", msg);
    });

    socket.on("disconnect", () => {
      // Find and remove user from userSocketMap
      for (let [userId, socketId] of userSocketMap.entries()) {
        if (socketId === socket.id) {
          userSocketMap.delete(userId);
          break;
        }
      }
    });
  });

  return io;
}

function getIO() {
  if (!io) {
    throw new Error("Socket.io not initialized! Call initSocket(server) first.");
  }
  return io;
}

function sendMessageToUser({ userId, userType, message }) {
  if (!userType || !message) {
    console.error(`❌ Missing parameters: ${JSON.stringify({ userId, userType, message })}`);
    return { success: false, error: "Missing userType or message" };
  }

  let eventName;
  let roomName;
  switch (userType) {
    case "rider":
      eventName = "riderMessage";
      roomName = "riders";
      break;
    case "customer":
      eventName = "customerMessage";
      roomName = "customers";
      break;
    case "admin":
      eventName = "adminMessage";
      roomName = "admin";
      break;
    default:
      console.error(`❌ Invalid userType: ${userType}`);
      return { success: false, error: `Invalid userType: ${userType}` };
  }

  try {
    if (userId) {
      // Send to specific user
      const socketId = userSocketMap.get(userId);
      if (!socketId) {
        console.error(`❌ No socket found for userId: ${userId}`);
        return { success: false, error: `User ${userId} is not connected` };
      }
      getIO().to(socketId).emit(eventName, message);
    } else {
      // Send to all users of the specified userType
      getIO().to(roomName).emit(eventName, message);
    }
    return { success: true };
  } catch (error) {
    console.error(`❌ Error sending message to ${userId ? `userId=${userId}` : `all ${userType}s`}:`, error);
    return { success: false, error: error.message };
  }
}

module.exports = { initSocket, getIO, sendMessageToUser };