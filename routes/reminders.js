const express = require("express");
const fs = require("fs");
const path = require("path");
const { randomUUID } = require("crypto");
const authenticateToken = require("../middleware/auth");

const router = express.Router();

const DATA_FILE = path.join(__dirname, "../data/reminders.json");

function readReminders() {
    if (!fs.existsSync(DATA_FILE)) {
        fs.writeFileSync(DATA_FILE, "[]");
    }

    return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
}

function saveReminders(reminders) {
    fs.writeFileSync(
        DATA_FILE,
        JSON.stringify(reminders, null, 2)
    );
}

// Get reminders belonging to the logged-in user
router.get("/", authenticateToken, (req, res) => {
    try {
        const reminders = readReminders();

        const userReminders = reminders.filter(
            reminder => reminder.userId === req.user.id
        );

        res.json(userReminders);
   } catch (error) {
    console.error("Reminder load error:", error);

    res.status(500).json({
        message: error.message
    });
}
});

// Add a new medicine reminder
router.post("/", authenticateToken, (req, res) => {
    try {
        const { medicineName, dosage, time, notes } = req.body;

        if (!medicineName || !dosage || !time) {
            return res.status(400).json({
                message: "Medicine name, dosage and time are required."
            });
        }

        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
            return res.status(400).json({
                message: "Please enter a valid reminder time."
            });
        }

        const reminders = readReminders();

        const newReminder = {
            id: randomUUID(),
            userId: req.user.id,
            medicineName: medicineName.trim(),
            dosage: dosage.trim(),
            time,
            notes: notes ? notes.trim() : "",
            createdAt: new Date().toISOString()
        };

        reminders.push(newReminder);
        saveReminders(reminders);

        res.status(201).json({
            message: "Medicine reminder saved successfully.",
            reminder: newReminder
        });
   } catch (error) {
    console.error("Reminder save error:", error);

    res.status(500).json({
        message: error.message
    });
}
});

// Delete a medicine reminder
router.delete("/:id", authenticateToken, (req, res) => {
    try {
        const reminders = readReminders();

        const updatedReminders = reminders.filter(
            reminder =>
                !(reminder.id === req.params.id &&
                  reminder.userId === req.user.id)
        );

        if (updatedReminders.length === reminders.length) {
            return res.status(404).json({
                message: "Reminder not found."
            });
        }

        saveReminders(updatedReminders);

        res.json({ message: "Reminder deleted successfully." });
    } catch (error) {
        res.status(500).json({ message: "Could not delete reminder." });
    }
});

module.exports = router;