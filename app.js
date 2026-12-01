const STORAGE_KEY = "huviin-sankhuu-transactions";
const categories = {
  income: ["Цалин", "Нэмэлт орлого", "Бэлэг", "Бусад"],
  expense: ["Хоол хүнс", "Тээвэр", "Орон байр", "Хэрэглээ", "Эрүүл мэнд", "Бусад"],
};

const form = document.querySelector("#transaction-form");
const typeInput = document.querySelector("#type");
const categoryInput = document.querySelector("#category");
const dateInput = document.querySelector("#date");
const descriptionInput = document.querySelector("#description");
const amountInput = document.querySelector("#amount");
const message = document.querySelector("#form-message");
const list = document.querySelector("#transaction-list");
const emptyState = document.querySelector("#empty-state");
const count = document.querySelector("#transaction-count");
const balanceOutput = document.querySelector("#balance");
const incomeOutput = document.querySelector("#income-total");
const expenseOutput = document.querySelector("#expense-total");

const amountFormatter = new Intl.NumberFormat("mn-MN", {
  maximumFractionDigits: 0,
});
const formatAmount = (amount) => `${amountFormatter.format(amount)} ₮`;
const dateFormatter = new Intl.DateTimeFormat("mn-MN", {
  year: "numeric",
  month: "short",
  day: "numeric",
});

function todayAsLocalDate() {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${today.getFullYear()}-${month}-${day}`;
}

function readTransactions() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return [];

  const parsed = JSON.parse(saved);
  if (!Array.isArray(parsed) || parsed.some((item) =>
    typeof item.id !== "string" ||
    typeof item.description !== "string" ||
    !Number.isFinite(item.amount) ||
    !["income", "expense"].includes(item.type) ||
    typeof item.category !== "string" ||
    !categories[item.type].includes(item.category) ||
    typeof item.date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(item.date) ||
    Number.isNaN(new Date(`${item.date}T00:00:00`).getTime())
  )) {
    throw new Error("Хадгалсан бүртгэлийн өгөгдөл буруу байна.");
  }
  return parsed;
}

let transactions = [];
let storageAvailable = true;

try {
  transactions = readTransactions();
} catch (error) {
  storageAvailable = false;
  message.textContent = `Хадгалсан мэдээллийг уншиж чадсангүй: ${error.message}`;
  message.classList.add("error");
}

function saveTransactions() {
  if (!storageAvailable) {
    showMessage("Өгөгдөл хадгалах боломжгүй байна. Browser-ийн хадгалалтын тохиргоог шалгана уу.", true);
    return false;
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
    return true;
  } catch (error) {
    storageAvailable = false;
    showMessage(`Төхөөрөмжид хадгалж чадсангүй: ${error.message}`, true);
    return false;
  }
}

function showMessage(text, isError = false) {
  message.textContent = text;
  message.classList.toggle("error", isError);
}

function updateCategories() {
  categoryInput.replaceChildren(...categories[typeInput.value].map((name) => {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    return option;
  }));
}

function render() {
  const income = transactions
    .filter((transaction) => transaction.type === "income")
    .reduce((sum, transaction) => sum + transaction.amount, 0);
  const expense = transactions
    .filter((transaction) => transaction.type === "expense")
    .reduce((sum, transaction) => sum + transaction.amount, 0);

  balanceOutput.textContent = formatAmount(income - expense);
  incomeOutput.textContent = formatAmount(income);
  expenseOutput.textContent = formatAmount(expense);
  count.textContent = `${transactions.length} бүртгэл`;
  emptyState.hidden = transactions.length > 0;
  list.replaceChildren();

  const sorted = [...transactions].sort((a, b) =>
    b.date.localeCompare(a.date) || b.id.localeCompare(a.id)
  );
  for (const transaction of sorted) {
    const item = document.createElement("article");
    item.className = "transaction-item";

    const icon = document.createElement("span");
    icon.className = `transaction-icon ${transaction.type}`;
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = transaction.type === "income" ? "↗" : "↙";

    const info = document.createElement("div");
    info.className = "transaction-info";
    const description = document.createElement("strong");
    description.textContent = transaction.description;
    const details = document.createElement("span");
    details.textContent = `${transaction.category} · ${dateFormatter.format(new Date(`${transaction.date}T00:00:00`))}`;
    info.append(description, details);

    const value = document.createElement("div");
    value.className = "transaction-amount";
    const amount = document.createElement("strong");
    amount.className = transaction.type === "income" ? "income-amount" : "expense-amount";
    amount.textContent = `${transaction.type === "income" ? "+" : "−"}${formatAmount(transaction.amount)}`;
    const typeLabel = document.createElement("small");
    typeLabel.textContent = transaction.type === "income" ? "Орлого" : "Зарлага";
    value.append(amount, typeLabel);

    const removeButton = document.createElement("button");
    removeButton.className = "delete-button";
    removeButton.type = "button";
    removeButton.textContent = "×";
    removeButton.setAttribute("aria-label", `${transaction.description} бүртгэлийг устгах`);
    removeButton.addEventListener("click", () => removeTransaction(transaction.id));

    item.append(icon, info, value, removeButton);
    list.append(item);
  }
}

function removeTransaction(id) {
  const previous = transactions;
  transactions = transactions.filter((transaction) => transaction.id !== id);
  if (!saveTransactions()) {
    transactions = previous;
    return;
  }
  showMessage("Бүртгэлийг устгалаа.");
  render();
}

typeInput.addEventListener("change", updateCategories);

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const amount = Number(amountInput.value);
  const description = descriptionInput.value.trim();

  if (!description || !Number.isSafeInteger(amount) || amount <= 0) {
    showMessage("Тайлбар болон 1-ээс их бүхэл дүн оруулна уу.", true);
    return;
  }

  const transaction = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    description,
    amount,
    type: typeInput.value,
    category: categoryInput.value,
    date: dateInput.value,
  };
  transactions = [transaction, ...transactions];
  if (!saveTransactions()) {
    transactions = transactions.filter((item) => item.id !== transaction.id);
    return;
  }

  form.reset();
  typeInput.value = "expense";
  dateInput.value = todayAsLocalDate();
  updateCategories();
  showMessage("Бүртгэлийг амжилттай нэмлээ.");
  render();
});

dateInput.value = todayAsLocalDate();
updateCategories();
render();
