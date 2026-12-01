// Registration
const registerForm = document.getElementById("registerForm");

if (registerForm) {
    registerForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const name = document.getElementById("name").value.trim();
        const email = document.getElementById("email").value.trim();
        const password = document.getElementById("password").value;
        const confirmPassword =
            document.getElementById("confirmPassword").value;

        const messageBox = document.getElementById("message");

        if (password !== confirmPassword) {
            messageBox.textContent = "Passwords do not match.";
            return;
        }

        try {
            const response = await fetch("/api/auth/register", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ name, email, password })
            });

            const data = await response.json();

            messageBox.textContent = data.message;

            if (response.ok) {
                setTimeout(() => {
                    window.location.href = "/login.html";
                }, 1000);
            }

        } catch (error) {
            messageBox.textContent = "Server connection failed.";
        }
    });
}

// Login
const loginForm = document.getElementById("loginForm");

if (loginForm) {
    loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const email = document.getElementById("email").value.trim();
        const password = document.getElementById("password").value;
        const messageBox = document.getElementById("message");

        try {
            const response = await fetch("/api/auth/login", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ email, password })
            });

            const data = await response.json();

            messageBox.textContent = data.message;

            if (response.ok) {
                localStorage.setItem("mediguideToken", data.token);
                localStorage.setItem(
                    "mediguideUser",
                    JSON.stringify(data.user)
                );

                window.location.href = "/chat.html";
            }

        } catch (error) {
            messageBox.textContent = "Server connection failed.";
        }
    });
}