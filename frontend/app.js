
// Temporary browser storage.
// Replace with Cloudflare Worker API calls during integration.
let tasks = JSON.parse(localStorage.getItem("tasks") || "[]");

const form = document.getElementById("task-form");

function saveTasks() {
    localStorage.setItem("tasks", JSON.stringify(tasks));
}

function renderTasks() {
    const columns = {
        "To Do": document.getElementById("todo"),
        "In Progress": document.getElementById("progress"),
        "Completed": document.getElementById("completed")
    };

    Object.values(columns).forEach(column => {
        column.replaceChildren();
    });

    tasks.forEach(task => {
        const card = document.createElement("article");
        card.className = "task-card";

        const heading = document.createElement("h3");
        heading.textContent = task.title;
        card.appendChild(heading);

        [
            task.description,
            "Assigned: " + task.assigned,
            "Due: " + task.dueDate
        ].forEach(text => {
            const paragraph = document.createElement("p");
            paragraph.textContent = text;
            card.appendChild(paragraph);
        });

        const status = document.createElement("select");

        Object.keys(columns).forEach(value => {
            const option = document.createElement("option");
            option.value = value;
            option.textContent = value;
            option.selected = value === task.status;
            status.appendChild(option);
        });

        status.addEventListener("change", () => {
            task.status = status.value;
            saveTasks();
            renderTasks();
        });

        const deleteButton = document.createElement("button");
        deleteButton.textContent = "Delete";

        deleteButton.addEventListener("click", () => {
            if (confirm("Delete this index card?")) {
                tasks = tasks.filter(t => t.id !== task.id);
                saveTasks();
                renderTasks();
            }
        });

        card.append(status, deleteButton);
        columns[task.status].appendChild(card);
    });
}

form.addEventListener("submit", event => {
    event.preventDefault();

    const task = {
        id: crypto.randomUUID(),
        title: document.getElementById("title").value.trim(),
        description: document.getElementById("description").value,
        assigned: document.getElementById("assigned").value.trim(),
        dueDate: document.getElementById("due-date").value,
        status: document.getElementById("status").value,
        createdAt: new Date().toISOString()
    };

    if (!task.title || !task.assigned) {
        alert("Please enter a title and assigned user.");
        return;
    }

    tasks.push(task);
    saveTasks();
    renderTasks();
    form.reset();
});

renderTasks();
