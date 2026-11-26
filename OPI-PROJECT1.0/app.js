"use strict";

(() => {
  const STORAGE_KEY = "my-schedule-state-v1";
  const NOTE_LIMIT = 1000;
  const DAYS = [
    { value: 1, title: "Понеділок" },
    { value: 2, title: "Вівторок" },
    { value: 3, title: "Середа" },
    { value: 4, title: "Четвер" },
    { value: 5, title: "П’ятниця" },
    { value: 6, title: "Субота" },
    { value: 0, title: "Неділя" }
  ];
  const DEFAULT_STATE = { lessons: [], tasks: [], notes: "", notesAreDemo: false, theme: "light" };

  const scheduleGrid = document.querySelector("#schedule-grid");
  const taskList = document.querySelector("#task-list");
  const calendarDays = document.querySelector("#calendar-days");
  const selectedDateHeading = document.querySelector("#selected-date-heading");
  const dayEventList = document.querySelector("#day-event-list");
  const storageStatus = document.querySelector("#storage-status");
  const demoNotice = document.querySelector("#demo-notice");
  const removeDemoButton = document.querySelector("#remove-demo-button");
  const lessonDialog = document.querySelector("#lesson-dialog");
  const taskDialog = document.querySelector("#task-dialog");
  const lessonForm = document.querySelector("#lesson-form");
  const taskForm = document.querySelector("#task-form");
  const notesInput = document.querySelector("#notes-input");
  const notesCounter = document.querySelector("#notes-counter");
  const notesStatus = document.querySelector("#notes-status");
  const notificationStatus = document.querySelector("#notification-status");
  const calendarMonth = new Date();
  let selectedDate = startOfDay(new Date());
  let state = { ...DEFAULT_STATE };
  let storageAvailable = true;
  let notesSaveTimer = 0;

  function makeId() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }

    return `entry-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }

  function makeDemoState() {
    return {
      lessons: [
        { id: makeId(), weekday: 1, start: "08:30", duration: 45, title: "Математика", room: "12", isDemo: true },
        { id: makeId(), weekday: 1, start: "09:30", duration: 45, title: "Українська мова", room: "5", isDemo: true },
        { id: makeId(), weekday: 2, start: "10:20", duration: 45, title: "Історія", room: "8", isDemo: true },
        { id: makeId(), weekday: 3, start: "09:30", duration: 45, title: "Англійська мова", room: "", isDemo: true },
        { id: makeId(), weekday: 4, start: "08:30", duration: 45, title: "Фізика", room: "14", isDemo: true },
        { id: makeId(), weekday: 5, start: "10:20", duration: 45, title: "Біологія", room: "", isDemo: true }
      ],
      tasks: [
        {
          id: makeId(),
          title: "Вправи з алгебри",
          dueDate: "2026-12-10",
          reminderAt: "",
          completed: false,
          isDemo: true
        },
        {
          id: makeId(),
          title: "Прочитати розділ з історії",
          dueDate: "2026-12-12",
          reminderAt: "",
          completed: false,
          isDemo: true
        }
      ],
      notes: "",
      notesAreDemo: false,
      theme: "light"
    };
  }

  function isValidState(value) {
    return Boolean(
      value &&
      typeof value === "object" &&
      Array.isArray(value.lessons) &&
      value.lessons.every((lesson) =>
        lesson &&
        typeof lesson.id === "string" &&
        Number.isInteger(Number(lesson.weekday)) &&
        typeof lesson.start === "string" &&
        typeof lesson.title === "string" &&
        Number.isFinite(Number(lesson.duration))
      ) &&
      Array.isArray(value.tasks) &&
      value.tasks.every((task) =>
        task &&
        typeof task.id === "string" &&
        typeof task.title === "string" &&
        typeof task.dueDate === "string" &&
        typeof task.completed === "boolean"
      ) &&
      typeof value.notes === "string" &&
      (value.theme === "light" || value.theme === "dark")
    );
  }

  function showStorageError(message) {
    storageStatus.textContent = message;
    storageStatus.hidden = false;
  }

  function loadState() {
    let saved;

    try {
      saved = localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      storageAvailable = false;
      showStorageError("Браузер заборонив доступ до сховища. Зміни не збережуться після закриття цієї сторінки.");
      return { ...DEFAULT_STATE };
    }

    if (saved === null) {
      const firstState = makeDemoState();
      state = firstState;
      saveState(firstState, "", false);
      return state;
    }

    let parsed;

    try {
      parsed = JSON.parse(saved);
    } catch (error) {
      storageAvailable = false;
      showStorageError("Збережені дані не вдалося прочитати. Вони не були перезаписані; резервуйте їх перед скиданням сховища.");
      return { ...DEFAULT_STATE };
    }

    if (!isValidState(parsed)) {
      storageAvailable = false;
      showStorageError("Формат збережених даних не розпізнано. Наявний запис не змінено.");
      return { ...DEFAULT_STATE };
    }

    return {
      ...DEFAULT_STATE,
      ...parsed,
      lessons: parsed.lessons,
      tasks: parsed.tasks,
      notesAreDemo: parsed.notesAreDemo === true
    };
  }

  function saveState(nextState, message, refresh = true) {
    if (!storageAvailable) {
      showStorageError("Зміни не збережені: спершу перевірте сховище цього браузера.");
      return false;
    }

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
    } catch (error) {
      showStorageError("Браузер не зміг зберегти зміни. Перевірте доступність сховища й вільне місце.");
      return false;
    }

    state = nextState;
    if (message) {
      notesStatus.textContent = message;
    }
    if (refresh) {
      renderAll();
    }
    return true;
  }

  function startOfDay(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  function dateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function formatDate(date) {
    return new Intl.DateTimeFormat("uk-UA", {
      day: "numeric",
      month: "long",
      year: "numeric"
    }).format(date);
  }

  function parseDate(value) {
    const [year, month, day] = value.split("-").map(Number);
    return new Date(year, month - 1, day);
  }

  function displayDate(value) {
    if (!value) {
      return "Дату не вказано";
    }
    return new Intl.DateTimeFormat("uk-UA", {
      day: "numeric",
      month: "long",
      year: "numeric"
    }).format(parseDate(value));
  }

  function formatEndTime(start, duration) {
    const [hours, minutes] = start.split(":").map(Number);
    const end = (hours * 60 + minutes + Number(duration)) % (24 * 60);
    return `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`;
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) {
      node.className = className;
    }
    if (text !== undefined) {
      node.textContent = text;
    }
    return node;
  }

  function makeButton(text, className, label, action) {
    const button = element("button", `button ${className}`, text);
    button.type = "button";
    if (label) {
      button.setAttribute("aria-label", label);
    }
    button.addEventListener("click", action);
    return button;
  }

  function orderedLessons(weekday) {
    return state.lessons
      .filter((lesson) => Number(lesson.weekday) === weekday)
      .sort((left, right) => left.start.localeCompare(right.start));
  }

  function renderSchedule() {
    scheduleGrid.replaceChildren();

    for (const day of DAYS) {
      const card = element("section", "day-card");
      const heading = element("h3", "", day.title);
      const lessons = orderedLessons(day.value);
      card.append(heading);

      if (lessons.length === 0) {
        card.append(element("p", "muted-text empty-state", "Занять цього дня поки немає."));
      } else {
        const list = element("ul");

        for (const lesson of lessons) {
          const item = element("li", "lesson-card");
          const end = formatEndTime(lesson.start, lesson.duration);
          item.append(element("p", "lesson-time", `${lesson.start}–${end}`));
          item.append(element("p", "lesson-title", lesson.title));
          if (lesson.room) {
            item.append(element("p", "lesson-meta", `Аудиторія ${lesson.room}`));
          }

          const actions = element("div", "item-actions");
          actions.append(makeButton("Змінити", "button-secondary button-compact", `Змінити пару «${lesson.title}»`, () => openLessonDialog(lesson)));
          actions.append(makeButton("Видалити", "button-danger button-compact", `Видалити пару «${lesson.title}»`, () => removeLesson(lesson)));
          item.append(actions);
          list.append(item);
        }
        card.append(list);
      }

      scheduleGrid.append(card);
    }
  }

  function renderTasks() {
    taskList.replaceChildren();

    const tasks = [...state.tasks].sort((left, right) =>
      Number(left.completed) - Number(right.completed) || left.dueDate.localeCompare(right.dueDate)
    );

    if (tasks.length === 0) {
      taskList.append(element("li", "notice notice-info", "Завдань поки немає. Додайте перше завдання."));
      return;
    }

    for (const task of tasks) {
      const item = element("li", `task-card${task.completed ? " is-complete" : ""}`);
      item.append(element("p", "task-title", task.title));
      item.append(element("p", "task-meta", `Строк здачі: ${displayDate(task.dueDate)}`));
      item.append(element("p", "task-status", task.completed ? "Виконано" : "До виконання"));
      if (task.reminderAt) {
        item.append(element("p", "task-meta", `Нагадування: ${task.reminderAt.replace("T", " ")}`));
      }

      const actions = element("div", "item-actions");
      const toggleText = task.completed ? "Повернути до завдань" : "Позначити виконаним";
      actions.append(makeButton(toggleText, "button-secondary", toggleText, () => toggleTask(task)));
      actions.append(makeButton("Змінити", "button-secondary button-compact", `Змінити завдання «${task.title}»`, () => openTaskDialog(task)));
      actions.append(makeButton("Видалити", "button-danger button-compact", `Видалити завдання «${task.title}»`, () => removeTask(task)));
      item.append(actions);
      taskList.append(item);
    }
  }

  function appendCalendarEvent(list, title, detail) {
    const item = element("li", "event-card");
    item.append(element("p", "event-title", title));
    item.append(element("p", "event-meta", detail));
    list.append(item);
  }

  function eventsOn(date) {
    const day = date.getDay();
    const lessons = orderedLessons(day).map((lesson) => ({
      start: lesson.start,
      title: lesson.title,
      detail: `Пара · ${lesson.start}–${formatEndTime(lesson.start, lesson.duration)}${lesson.room ? ` · аудиторія ${lesson.room}` : ""}`
    }));
    const tasks = state.tasks
      .filter((task) => task.dueDate === dateKey(date))
      .map((task) => ({ start: "23:59", title: task.title, detail: `Завдання · до ${displayDate(task.dueDate)}` }));
    return [...lessons, ...tasks].sort((left, right) => left.start.localeCompare(right.start));
  }

  function renderSelectedDay() {
    selectedDateHeading.textContent = formatDate(selectedDate);
    dayEventList.replaceChildren();
    const events = eventsOn(selectedDate);

    if (events.length === 0) {
      dayEventList.append(element("li", "notice notice-info", "На цей день подій немає."));
      return;
    }

    for (const event of events) {
      appendCalendarEvent(dayEventList, event.title, event.detail);
    }
  }

  function renderCalendar() {
    document.querySelector("#month-heading").textContent = new Intl.DateTimeFormat("uk-UA", {
      month: "long",
      year: "numeric"
    }).format(calendarMonth);

    calendarDays.replaceChildren();
    const firstOfMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
    const gridStart = new Date(
      firstOfMonth.getFullYear(),
      firstOfMonth.getMonth(),
      1 - ((firstOfMonth.getDay() + 6) % 7)
    );

    for (let index = 0; index < 42; index += 1) {
      const date = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + index);
      const key = dateKey(date);
      const dayEvents = eventsOn(date);
      const button = element("button", "calendar-day", String(date.getDate()));
      button.type = "button";
      button.setAttribute("aria-label", `${formatDate(date)}${dayEvents.length ? `, подій: ${dayEvents.length}` : ", подій немає"}`);
      button.setAttribute("aria-pressed", String(key === dateKey(selectedDate)));

      if (key === dateKey(selectedDate)) {
        button.classList.add("is-selected");
      }
      if (date.getMonth() !== calendarMonth.getMonth()) {
        button.classList.add("is-outside");
      }
      if (dayEvents.length > 0) {
        button.classList.add("has-events");
      }

      button.addEventListener("click", () => {
        selectedDate = startOfDay(date);
        if (date.getMonth() !== calendarMonth.getMonth()) {
          calendarMonth.setFullYear(date.getFullYear(), date.getMonth(), 1);
        }
        renderCalendar();
        renderSelectedDay();
      });

      calendarDays.append(button);
    }

    renderSelectedDay();
  }

  function renderNotes() {
    if (notesInput.value !== state.notes) {
      notesInput.value = state.notes;
    }
    notesCounter.textContent = `${state.notes.length.toLocaleString("uk-UA")} із ${NOTE_LIMIT.toLocaleString("uk-UA")} символів`;
  }

  function renderDemoNotice() {
    const demoLessons = state.lessons.filter((lesson) => lesson.isDemo).length;
    const demoTasks = state.tasks.filter((task) => task.isDemo).length;
    const notesAreDemo = state.notesAreDemo && state.notes.length > 0;
    const hasDemoData = demoLessons + demoTasks > 0 || notesAreDemo;
    demoNotice.hidden = !hasDemoData;
    removeDemoButton.hidden = !hasDemoData;

    if (hasDemoData) {
      demoNotice.textContent =
        `Показано приклади, а не ваш розклад: ${demoLessons} пар і ${demoTasks} завдань. Замініть їх власними або видаліть приклади.`;
    }
  }

  function renderAll() {
    document.body.dataset.theme = state.theme;
    document.querySelector("#theme-button").textContent =
      state.theme === "dark" ? "Увімкнути світлу тему" : "Увімкнути темну тему";
    renderSchedule();
    renderTasks();
    renderCalendar();
    renderNotes();
    renderDemoNotice();
  }

  function openLessonDialog(lesson) {
    lessonForm.reset();
    document.querySelector("#lesson-error").hidden = true;
    document.querySelector("#lesson-id").value = lesson ? lesson.id : "";
    document.querySelector("#lesson-dialog-heading").textContent = lesson ? "Змінити пару" : "Додати пару";
    if (lesson) {
      document.querySelector("#lesson-title").value = lesson.title;
      document.querySelector("#lesson-day").value = String(lesson.weekday);
      document.querySelector("#lesson-time").value = lesson.start;
      document.querySelector("#lesson-duration").value = String(lesson.duration);
      document.querySelector("#lesson-room").value = lesson.room || "";
    }
    lessonDialog.showModal();
    document.querySelector("#lesson-title").focus();
  }

  function removeLesson(lesson) {
    if (!window.confirm(`Видалити пару «${lesson.title}» з розкладу?`)) {
      return;
    }
    const nextState = {
      ...state,
      lessons: state.lessons.filter((item) => item.id !== lesson.id)
    };
    saveState(nextState, "Пару видалено.");
  }

  function openTaskDialog(task) {
    taskForm.reset();
    document.querySelector("#task-error").hidden = true;
    document.querySelector("#task-id").value = task ? task.id : "";
    document.querySelector("#task-dialog-heading").textContent = task ? "Змінити завдання" : "Додати завдання";
    if (task) {
      document.querySelector("#task-title").value = task.title;
      document.querySelector("#task-due").value = task.dueDate;
      document.querySelector("#task-reminder").value = task.reminderAt || "";
    }
    taskDialog.showModal();
    document.querySelector("#task-title").focus();
  }

  function toggleTask(task) {
    const updatedTask = { ...task, completed: !task.completed, isDemo: false };
    const nextState = {
      ...state,
      tasks: state.tasks.map((item) => item.id === task.id ? updatedTask : item)
    };
    const message = updatedTask.completed ? "Завдання позначено виконаним." : "Завдання повернуто до списку невиконаних.";
    saveState(nextState, message);
  }

  function removeTask(task) {
    if (!window.confirm(`Видалити завдання «${task.title}»?`)) {
      return;
    }
    const nextState = {
      ...state,
      tasks: state.tasks.filter((item) => item.id !== task.id)
    };
    saveState(nextState, "Завдання видалено.");
  }

  lessonForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!lessonForm.reportValidity()) {
      return;
    }

    const formData = new FormData(lessonForm);
    const id = String(formData.get("id") || "");
    const existing = state.lessons.find((lesson) => lesson.id === id);
    const title = String(formData.get("title") || "").trim();
    const start = String(formData.get("start") || "");
    const duration = Number(formData.get("duration"));
    const weekday = Number(formData.get("weekday"));

    if (!title || !start || !Number.isInteger(weekday) || !Number.isFinite(duration) || duration < 5 || duration > 300) {
      document.querySelector("#lesson-error").textContent = "Перевірте назву, день, час і тривалість заняття.";
      document.querySelector("#lesson-error").hidden = false;
      return;
    }

    const lesson = {
      id: existing ? existing.id : makeId(),
      weekday,
      start,
      duration,
      title,
      room: String(formData.get("room") || "").trim(),
      isDemo: false
    };
    const lessons = existing
      ? state.lessons.map((item) => item.id === existing.id ? lesson : item)
      : [...state.lessons, lesson];
    if (saveState({ ...state, lessons }, existing ? "Зміни пари збережено." : "Пару додано до розкладу.")) {
      lessonDialog.close();
    }
  });

  taskForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!taskForm.reportValidity()) {
      return;
    }

    const formData = new FormData(taskForm);
    const id = String(formData.get("id") || "");
    const existing = state.tasks.find((task) => task.id === id);
    const title = String(formData.get("title") || "").trim();
    const dueDate = String(formData.get("dueDate") || "");
    const reminderAt = String(formData.get("reminderAt") || "");

    if (!title || !dueDate) {
      document.querySelector("#task-error").textContent = "Вкажіть назву завдання та строк здачі.";
      document.querySelector("#task-error").hidden = false;
      return;
    }

    if (reminderAt && reminderAt.slice(0, 10) < dateKey(new Date())) {
      document.querySelector("#task-error").textContent = "Виберіть дату нагадування не раніше сьогодні.";
      document.querySelector("#task-error").hidden = false;
      return;
    }

    const task = {
      id: existing ? existing.id : makeId(),
      title,
      dueDate,
      reminderAt,
      completed: existing ? existing.completed : false,
      isDemo: false
    };
    const tasks = existing
      ? state.tasks.map((item) => item.id === existing.id ? task : item)
      : [...state.tasks, task];
    if (saveState({ ...state, tasks }, existing ? "Зміни завдання збережено." : "Завдання додано.")) {
      taskDialog.close();
    }
  });

  document.querySelector("#add-lesson-button").addEventListener("click", () => openLessonDialog(null));
  document.querySelector("#add-task-button").addEventListener("click", () => openTaskDialog(null));

  for (const dialog of [lessonDialog, taskDialog]) {
    dialog.querySelectorAll(".close-dialog").forEach((button) => {
      button.addEventListener("click", () => dialog.close());
    });
  }

  document.querySelector("#previous-month-button").addEventListener("click", () => {
    calendarMonth.setMonth(calendarMonth.getMonth() - 1, 1);
    renderCalendar();
  });

  document.querySelector("#next-month-button").addEventListener("click", () => {
    calendarMonth.setMonth(calendarMonth.getMonth() + 1, 1);
    renderCalendar();
  });

  document.querySelector("#theme-button").addEventListener("click", () => {
    const theme = state.theme === "dark" ? "light" : "dark";
    saveState({ ...state, theme }, `Увімкнено тему «${theme === "dark" ? "темна" : "світла"}».`);
  });

  document.querySelector("#remove-demo-button").addEventListener("click", () => {
    if (!window.confirm("Видалити тільки демонстраційні пари, завдання й текст нотатки?")) {
      return;
    }

    const nextState = {
      ...state,
      lessons: state.lessons.filter((lesson) => !lesson.isDemo),
      tasks: state.tasks.filter((task) => !task.isDemo),
      notes: state.notesAreDemo ? "" : state.notes,
      notesAreDemo: false
    };
    saveState(nextState, "Демонстраційні дані видалено.");
  });

  function updateNotesCounter() {
    notesCounter.textContent = `${notesInput.value.length.toLocaleString("uk-UA")} із ${NOTE_LIMIT.toLocaleString("uk-UA")} символів`;
  }

  function saveNotes() {
    clearTimeout(notesSaveTimer);
    const notes = notesInput.value.slice(0, NOTE_LIMIT);
    if (notes !== notesInput.value) {
      notesInput.value = notes;
    }
    const nextState = { ...state, notes, notesAreDemo: false };
    if (saveState(nextState, "Нотатку збережено.", false)) {
      notesCounter.textContent = `${notes.length.toLocaleString("uk-UA")} із ${NOTE_LIMIT.toLocaleString("uk-UA")} символів`;
    } else {
      notesStatus.textContent = "Не вдалося зберегти нотатку. Перевірте сховище браузера.";
    }
  }

  notesInput.addEventListener("input", () => {
    updateNotesCounter();
    notesStatus.textContent = "Збереження…";
    clearTimeout(notesSaveTimer);
    notesSaveTimer = window.setTimeout(saveNotes, 300);
  });
  notesInput.addEventListener("blur", saveNotes);

  document.querySelector("#notification-button").addEventListener("click", async () => {
    if (!("Notification" in window)) {
      notificationStatus.textContent = "Цей браузер не підтримує сповіщення.";
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      if (permission === "granted") {
        notificationStatus.textContent = "Сповіщення дозволені. Для нагадування залиште цю сторінку відкритою.";
      } else if (permission === "denied") {
        notificationStatus.textContent = "Сповіщення заборонені у налаштуваннях браузера.";
      } else {
        notificationStatus.textContent = "Дозвіл на сповіщення не надано.";
      }
    } catch (error) {
      notificationStatus.textContent = "Браузеру не вдалося запросити дозвіл на сповіщення.";
    }
  });

  function localDateTimeKey(date) {
    return `${dateKey(date)}T${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  }

  function checkReminders() {
    if (!("Notification" in window) || Notification.permission !== "granted" || document.visibilityState !== "visible") {
      return;
    }

    const now = new Date();
    const nowKey = localDateTimeKey(now);
    const earliestKey = localDateTimeKey(new Date(now.getTime() - 60_000));
    const dueTasks = state.tasks.filter((task) =>
      !task.completed &&
      task.reminderAt &&
      !task.reminded &&
      task.reminderAt <= nowKey &&
      task.reminderAt >= earliestKey
    );

    for (const task of dueTasks) {
      try {
        new Notification("Нагадування про завдання", { body: task.title });
        const tasks = state.tasks.map((item) => item.id === task.id ? { ...item, reminded: true } : item);
        saveState({ ...state, tasks }, "Нагадування надіслано.");
      } catch (error) {
        notificationStatus.textContent = "Браузер не зміг показати сповіщення. Перевірте дозволи сайту.";
      }
    }
  }

  state = loadState();
  renderAll();
  window.setInterval(checkReminders, 10_000);
})();
