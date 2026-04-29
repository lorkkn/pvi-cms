async function attemptLogin() {
  const firstName = document.getElementById("firstName").value.trim();
  const lastName = document.getElementById("lastName").value.trim();
  const errorDiv = document.getElementById("error-msg");

  if (!firstName || !lastName) {
    errorDiv.innerText = "No field should be empty";
    return;
  }

  try {
    const response = await fetch("http://localhost:3000/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ firstName, lastName }),
    });

    const result = await response.json();

    if (result.success) {
      sessionStorage.setItem("chat_user", JSON.stringify(result.user));
      window.location.href = "chat/chat.html";
    } else {
      errorDiv.innerText = result.message;
    }
  } catch (error) {
    errorDiv.innerText =
      "Server connection error";
  }
}