
// Temporary local storage.
// Replace with Cloudflare Worker API calls during integration.
let tasks = JSON.parse(localStorage.getItem("tasks") || "[]");

let editingId = null;

let pendingDeleteId = null;

const deleteDialog = document.getElementById("delete-dialog");
const confirmDelete = document.getElementById("confirm-delete");
const cancelDelete = document.getElementById("cancel-delete");
const closeDialog = document.getElementById("close-dialog");
const form = document.getElementById("task-form");
const filter = document.getElementById("filter");
const submitButton = document.getElementById("submit-button");
const cancelButton = document.getElementById("cancel-edit");

const columns = {
    "To Do": document.getElementById("todo"),
    "In Progress": document.getElementById("progress"),
    "Completed": document.getElementById("completed")
};

// Save tasks to browser storage.
function saveTasks() {
    localStorage.setItem("tasks", JSON.stringify(tasks));
}

// Record a timestamped change
function addHistory(task, action) {
    if (!task.history) {
        task.history = [];
    }

    task.history.push({
        action: action,
        timestamp: new Date().toISOString()
    });
}

// Update dashboard counts.
function updateCounts() {
    const todo = tasks.filter(t => t.status === "To Do").length;
    const progress = tasks.filter(t => t.status === "In Progress").length;
    const completed = tasks.filter(t => t.status === "Completed").length;

    document.getElementById("task-counts").textContent =
        `Total: ${tasks.length} | To Do: ${todo} | In Progress: ${progress} | Completed: ${completed}`;
}

// Display existing task information in the form
function editTask(task) {
    editingId = task.id;

    document.getElementById("title").value = task.title;
    document.getElementById("description").value = task.description;
    document.getElementById("assigned").value = task.assigned;
    document.getElementById("due-date").value = task.dueDate;
    document.getElementById("status").value = task.status;

    submitButton.textContent = "Save Changes";
    cancelButton.hidden = false;

    form.scrollIntoView({ behavior: "smooth" });
}

// Reset the form after creating or editing.
function resetForm() {
    editingId = null;
    form.reset();
    submitButton.textContent = "+ Add Card";
    cancelButton.hidden = true;
}

// Display all task cards.
function renderTasks() {
    Object.values(columns).forEach(column => {
        column.replaceChildren();
    });

    // Apply the selected status filter.
    const selectedFilter = filter.value;

    Object.entries(columns).forEach(([status, column]) => {
        column.parentElement.hidden =
            selectedFilter !== "All" &&
            selectedFilter !== status;
    });

    const visibleTasks = tasks.filter(task =>
        selectedFilter === "All" ||
        task.status === selectedFilter
    );

    visibleTasks.forEach(task => {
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

        // Status dropdown.
        const status = document.createElement("select");

        Object.keys(columns).forEach(value => {
            const option = document.createElement("option");
            option.value = value;
            option.textContent = value;
            option.selected = value === task.status;
            status.appendChild(option);
        });

        status.addEventListener("change", () => {
            addHistory(
                task,
                `Status changed from ${task.status} to ${status.value}`
            );

            task.status = status.value;
            saveTasks();
            renderTasks();
        });

        // Card action buttons.
        const actions = document.createElement("div");
        actions.className = "card-actions";

        const editButton = document.createElement("button");
        editButton.textContent = "Edit";
        editButton.onclick = () => editTask(task);

        const historyButton = document.createElement("button");
        historyButton.textContent = "History";

        const deleteButton = document.createElement("button");
        deleteButton.textContent = "Delete";

        deleteButton.onclick = () => {
            pendingDeleteId = task.id;

            document.getElementById("delete-message").textContent =
                `Are you sure you want to permanently delete "${task.title}"?`;

            deleteDialog.showModal();
        };

        // Timestamped task history.
        const historyPanel = document.createElement("div");
        historyPanel.className = "task-history";
        historyPanel.hidden = true;

        const historyTitle = document.createElement("strong");
        historyTitle.textContent = "Change History";
        historyPanel.appendChild(historyTitle);

        const history = task.history || [];

        if (history.length === 0) {
            const entry = document.createElement("p");
            entry.textContent = "No recorded changes.";
            historyPanel.appendChild(entry);
        }

        history.forEach(item => {
            const entry = document.createElement("p");

            entry.textContent =
                `${new Date(item.timestamp).toLocaleString()} — ${item.action}`;

            historyPanel.appendChild(entry);
        });

        historyButton.onclick = () => {
            historyPanel.hidden = !historyPanel.hidden;
        };

        actions.append(editButton, historyButton, deleteButton);
        card.append(status, actions, historyPanel);

        columns[task.status].appendChild(card);
    });

    updateCounts();
}

// Handle task creation and editing.
form.addEventListener("submit", event => {
    event.preventDefault();

    const values = {
        title: document.getElementById("title").value.trim(),
        description: document.getElementById("description").value,
        assigned: document.getElementById("assigned").value.trim(),
        dueDate: document.getElementById("due-date").value,
        status: document.getElementById("status").value
    };

    if (!values.title || !values.assigned) {
        alert("Please enter a title and assigned user.");
        return;
    }

    if (editingId !== null) {
        // Update an existing task.
        const task = tasks.find(t => t.id === editingId);

        if (!task) {
            resetForm();
            return;
        }

        Object.keys(values).forEach(key => {
            if (task[key] !== values[key]) {
                addHistory(
                    task,
                    `${key} changed from "${task[key]}" to "${values[key]}"`
                );
            }
        });

        Object.assign(task, values);
        task.updatedAt = new Date().toISOString();

    } else {
        // Create a new task.
        const task = {
            id: crypto.randomUUID(),
            ...values,
            createdAt: new Date().toISOString(),
            history: []
        };

        addHistory(task, "Task created");
        tasks.push(task);
    }

    saveTasks();
    resetForm();
    renderTasks();
});

// Filter tasks when the dropdown changes.
filter.addEventListener("change", renderTasks);

// Cancel an edit
cancelButton.addEventListener("click", resetForm);

// Confirm task deletion.
confirmDelete.addEventListener("click", () => {
    if (pendingDeleteId === null) {
        return;
    }

    tasks = tasks.filter(t => t.id !== pendingDeleteId);

    if (editingId === pendingDeleteId) {
        resetForm();
    }

    saveTasks();
    deleteDialog.close();
    renderTasks();
});

// Cancel task deletion.
cancelDelete.addEventListener("click", () => {
    deleteDialog.close();
});

// Close the dialog using the X button.
closeDialog.addEventListener("click", () => {
    deleteDialog.close();
});

// Clear pending deletion whenever the dialog closes.
deleteDialog.addEventListener("close", () => {
    pendingDeleteId = null;
});

// Initial page render
renderTasks();
