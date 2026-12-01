const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
const { randomUUID } = require("crypto");

const DATA_DIR = path.join(__dirname, "../data");
const USERS_FILE = path.join(DATA_DIR, "users.json");

if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
}

if (!fs.existsSync(USERS_FILE)) {
    fs.writeFileSync(USERS_FILE, "[]");
}

function readUsers() {
    try {
        return JSON.parse(fs.readFileSync(USERS_FILE, "utf8"));
    } catch (error) {
        throw new Error("Unable to read users database.");
    }
}

function writeUsers(users) {
    fs.writeFileSync(
        USERS_FILE,
        JSON.stringify(users, null, 2)
    );
}

async function createUser(name, email, password) {
    const users = readUsers();

    const existingUser = users.find(
        user => user.email === email.toLowerCase()
    );

    if (existingUser) {
        throw new Error("Email already registered.");
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const newUser = {
        id: randomUUID(),
        name,
        email: email.toLowerCase(),
        password: hashedPassword,
        createdAt: new Date().toISOString()
    };

    users.push(newUser);
    writeUsers(users);

    return {
        id: newUser.id,
        name: newUser.name,
        email: newUser.email
    };
}

async function findUserByEmail(email) {
    const users = readUsers();

    return users.find(
        user => user.email === email.toLowerCase()
    ) || null;
}

module.exports = {
    createUser,
    findUserByEmail
};