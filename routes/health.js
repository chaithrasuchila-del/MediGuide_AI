
const express = require("express");
const fs = require("fs");
const path = require("path");
const { randomUUID } = require("crypto");

const authenticateToken = require("../middleware/auth");

const router = express.Router();

const HEALTH_FILE = path.join(__dirname, "../data/health.json");

function readHealthRecords() {
    try {
        const records = JSON.parse(
            fs.readFileSync(HEALTH_FILE, "utf8")
        );

        return Array.isArray(records) ? records : [];
    } catch (error) {
        return [];
    }
}

function saveHealthRecords(records) {
    fs.writeFileSync(
        HEALTH_FILE,
        JSON.stringify(records, null, 2)
    );
}

// GET: View the logged-in user's health records
router.get("/", authenticateToken, (req, res) => {
    try {
        const records = readHealthRecords();

        const userRecords = records
            .filter(record => record.userId === req.user.id)
            .sort((a, b) => b.date.localeCompare(a.date));

        res.json({
            success: true,
            records: userRecords
        });

    } catch (error) {
        console.error("Health history error:", error);

        res.status(500).json({
            message: "Unable to load health records."
        });
    }
});

// POST: Save a new health record
router.post("/", authenticateToken, (req, res) => {
    try {
        const {
            date,
            waterMl,
            sleepHours,
            steps,
            weightKg
        } = req.body;

        const values = {
            waterMl,
            sleepHours,
            steps,
            weightKg
        };

        const limits = {
            waterMl: [0, 10000],
            sleepHours: [0, 24],
            steps: [0, 100000],
            weightKg: [1, 500]
        };

        const record = {};

        for (const field of Object.keys(values)) {
            const value = values[field];

            if (value === "" || value === null || value === undefined) {
                record[field] = null;
                continue;
            }

            const number = Number(value);
            const [min, max] = limits[field];

            if (!Number.isFinite(number) || number < min || number > max) {
                return res.status(400).json({
                    message: `Invalid value for ${field}.`
                });
            }

            record[field] = number;
        }

        if (Object.values(record).every(value => value === null)) {
            return res.status(400).json({
                message: "Enter at least one health measurement."
            });
        }

        const recordDate = date ||
            new Date().toISOString().slice(0, 10);

        if (!/^\d{4}-\d{2}-\d{2}$/.test(recordDate) ||
            Number.isNaN(Date.parse(recordDate + "T00:00:00Z"))) {
            return res.status(400).json({
                message: "Please enter a valid date."
            });
        }

        const records = readHealthRecords();

        const newRecord = {
            id: randomUUID(),
            userId: req.user.id,
            date: recordDate,
            ...record,
            createdAt: new Date().toISOString()
        };

        records.push(newRecord);
        saveHealthRecords(records);

        res.status(201).json({
            success: true,
            message: "Health record saved successfully!",
            record: newRecord
        });

    } catch (error) {
        console.error("Health save error:", error);

        res.status(500).json({
            message: "Unable to save health record."
        });
    }
});

// DELETE: Delete one of the logged-in user's records
router.delete("/:id", authenticateToken, (req, res) => {
    try {
        const records = readHealthRecords();

        const updatedRecords = records.filter(record =>
            !(record.id === req.params.id &&
              record.userId === req.user.id)
        );

        if (updatedRecords.length === records.length) {
            return res.status(404).json({
                message: "Health record not found."
            });
        }

        saveHealthRecords(updatedRecords);

        res.json({
            success: true,
            message: "Health record deleted successfully."
        });

    } catch (error) {
        console.error("Health delete error:", error);

        res.status(500).json({
            message: "Unable to delete health record."
        });
    }
});

module.exports = router;
