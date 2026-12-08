import { useEffect, useMemo, useState } from "react";
import { isSupabaseConfigured, supabase } from "./lib/supabase.js";

const categories = {
  income: ["Цалин", "Нэмэлт орлого", "Бэлэг", "Бусад"],
  expense: ["Хоол хүнс", "Тээвэр", "Орон байр", "Хэрэглээ", "Эрүүл мэнд", "Бусад"],
};

const amountFormatter = new Intl.NumberFormat("mn-MN", { maximumFractionDigits: 0 });
const formatAmount = (amount) => `${amountFormatter.format(amount)} ₮`;
const formatDate = (date) => new Intl.DateTimeFormat("mn-MN", {
  year: "numeric",
  month: "short",
  day: "numeric",
}).format(new Date(`${date}T00:00:00`));

function todayAsLocalDate() {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${today.getFullYear()}-${month}-${day}`;
}

function getAuthErrorMessage(error) {
  const errorMessage = error instanceof Error ? error.message : "";
  if (
    error?.status === 429 ||
    error?.code === "email_rate_limit_exceeded" ||
    /rate.?limit|too many requests/i.test(errorMessage)
  ) {
    return "Баталгаажуулах имэйлийг хэт олон удаа хүссэн байна. Одоохондоо дахин бүртгүүлэх гэж бүү оролдоорой. Түр хүлээгээд имэйлийн Inbox болон Spam хавтсаа шалгана уу. Бүртгэл үүссэн байж магадгүй тул дараа нь “Нэвтрэх” хэсгээс оролдоорой.";
  }
  return errorMessage || "Нэвтрэх үед алдаа гарлаа.";
}

export function App() {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [transactions, setTransactions] = useState([]);
  const [transactionsLoading, setTransactionsLoading] = useState(false);
  const [authMode, setAuthMode] = useState("signin");
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [type, setType] = useState("expense");
  const [date, setDate] = useState(todayAsLocalDate);

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return undefined;
    }

    let active = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setAuthMessage(error.message);
      setSession(data?.session ?? null);
      setAuthLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthMessage("");
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session) {
      setTransactions([]);
      return undefined;
    }

    let active = true;
    setTransactionsLoading(true);
    supabase
      .from("transactions")
      .select("id, description, amount, transaction_type, category, transaction_date, created_at")
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(200)
      .then(({ data, error }) => {
        if (active) {
          if (error) {
            setTransactions([]);
            setMessage(error.message);
            setIsError(true);
          } else {
            setTransactions(data.map(toClientTransaction));
          }
        }
      })
      .catch((error) => {
        if (active) {
          setTransactions([]);
          setMessage(error instanceof Error ? error.message : "Бүртгэл ачаалахад алдаа гарлаа.");
          setIsError(true);
        }
      })
      .finally(() => {
        if (active) setTransactionsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [session]);

  const totals = useMemo(() => transactions.reduce((result, transaction) => {
    result[transaction.type] += transaction.amount;
    return result;
  }, { income: 0, expense: 0 }), [transactions]);

  async function handleAuth(event) {
    event.preventDefault();
    if (authSubmitting) return;
    setAuthMessage("");
    setAuthSubmitting(true);
    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") || "").trim();
    const password = String(formData.get("password") || "");
    try {
      const result = authMode === "signup"
        ? await supabase.auth.signUp({
            email,
            password,
            options: { emailRedirectTo: window.location.origin },
          })
        : await supabase.auth.signInWithPassword({ email, password });

      if (result.error) {
        setAuthMessage(getAuthErrorMessage(result.error));
      } else if (authMode === "signup" && !result.data.session) {
        setAuthMessage("Бүртгэл үүслээ. Имэйлээ шалгаад хаягаа баталгаажуулна уу.");
      }
    } catch (error) {
      setAuthMessage(getAuthErrorMessage(error));
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setMessage("");
    setIsError(false);
    const formData = new FormData(form);
    try {
      const { data, error } = await supabase
        .from("transactions")
        .insert({
          user_id: session.user.id,
          description: String(formData.get("description") || "").trim(),
          amount: Number(formData.get("amount")),
          transaction_type: type,
          category: String(formData.get("category") || ""),
          transaction_date: date,
        })
        .select("id, description, amount, transaction_type, category, transaction_date, created_at")
        .single();
      if (error) throw error;

      setTransactions((current) => [toClientTransaction(data), ...current]);
      form.reset();
      setType("expense");
      setDate(todayAsLocalDate());
      setMessage("Бүртгэл амжилттай нэмэгдлээ.");
    } catch (error) {
      setIsError(true);
      setMessage(error instanceof Error ? error.message : "Бүртгэл нэмэхэд алдаа гарлаа.");
    }
  }

  async function handleDelete(id) {
    setMessage("");
    setIsError(false);
    try {
      const { data, error } = await supabase
        .from("transactions")
        .delete()
        .eq("id", id)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Бүртгэл олдсонгүй.");

      setTransactions((current) => current.filter((item) => item.id !== id));
      setMessage("Бүртгэлийг устгалаа.");
    } catch (error) {
      setIsError(true);
      setMessage(error instanceof Error ? error.message : "Бүртгэл устгахад алдаа гарлаа.");
    }
  }

  async function handleSignOut() {
    const { error } = await supabase.auth.signOut();
    if (error) {
      setIsError(true);
      setMessage(error.message);
    }
  }

  if (authLoading) {
    return <main className="mx-auto max-w-5xl px-5 py-20 text-center text-slate-500">Ачаалж байна...</main>;
  }

  if (!isSupabaseConfigured) {
    return (
      <main className="mx-auto max-w-xl px-5 py-20">
        <section className="rounded-3xl border border-amber-200 bg-white p-8 shadow-sm">
          <p className="text-sm font-bold uppercase tracking-[.18em] text-amber-700">Тохиргоо дутуу</p>
          <h1 className="mt-3 font-display text-3xl font-extrabold">Supabase-ээ холбоё</h1>
          <p className="mt-3 leading-7 text-slate-600">
            Төслийн үндсэн хавтсанд <code className="rounded bg-slate-100 px-1.5 py-0.5">.env</code> файл үүсгээд
            Supabase-ийн Project URL болон publishable/anon key-гээ оруулна уу.
          </p>
          <p className="mt-4 text-sm text-slate-500">
            Нууц service_role key-г frontend тохиргоонд хэзээ ч бүү оруулаарай.
          </p>
        </section>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg items-center px-5 py-12">
        <section className="w-full rounded-3xl border border-slate-200 bg-white p-7 shadow-card sm:p-9">
          <a className="inline-flex items-center gap-3 font-display font-extrabold text-slate-900" href="/">
            <span className="grid size-10 place-items-center rounded-xl bg-emerald-800 text-lg text-white">₮</span>
            Миний санхүү
          </a>
          <p className="mt-8 text-xs font-bold uppercase tracking-[.18em] text-emerald-800">ХУВИЙН САНХҮҮ</p>
          <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight">
            {authMode === "signin" ? "Тавтай морил" : "Шинэ бүртгэл үүсгэх"}
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-500">Бүртгэлүүд тань зөвхөн таны дансанд хадгалагдана.</p>
          <form className="mt-7 space-y-4" onSubmit={handleAuth}>
            <label className="block text-sm font-semibold text-slate-700" htmlFor="email">Имэйл</label>
            <input className="field -mt-2" id="email" name="email" type="email" autoComplete="email" required />
            <label className="block text-sm font-semibold text-slate-700" htmlFor="password">Нууц үг</label>
            <input className="field -mt-2" id="password" name="password" type="password" autoComplete={authMode === "signin" ? "current-password" : "new-password"} minLength="8" required />
            <button className="primary-button w-full disabled:cursor-wait disabled:opacity-70" type="submit" disabled={authSubmitting}>
              {authSubmitting ? "Түр хүлээнэ үү..." : authMode === "signin" ? "Нэвтрэх" : "Бүртгүүлэх"}
              {!authSubmitting && <span aria-hidden="true">→</span>}
            </button>
          </form>
          {authMessage && <p className="mt-4 text-sm text-rose-700" role="status">{authMessage}</p>}
          <button
            className="mt-5 text-sm font-semibold text-emerald-800 underline-offset-4 hover:underline"
            type="button"
            disabled={authSubmitting}
            onClick={() => {
              setAuthMessage("");
              setAuthMode(authMode === "signin" ? "signup" : "signin");
            }}
          >
            {authMode === "signin" ? "Шинэ хэрэглэгч үү? Бүртгүүлэх" : "Бүртгэлтэй юу? Нэвтрэх"}
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-8 sm:px-6 lg:px-8">
      <header className="flex min-h-20 items-center justify-between border-b border-slate-200">
        <a className="inline-flex items-center gap-3 font-display font-extrabold text-slate-900" href="/">
          <span className="grid size-9 place-items-center rounded-xl bg-emerald-800 text-white">₮</span>
          Миний санхүү
        </a>
        <div className="flex items-center gap-3">
          <span className="hidden max-w-48 truncate text-xs text-slate-500 sm:block">{session.user.email}</span>
          <button className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-white" type="button" onClick={handleSignOut}>
            Гарах
          </button>
        </div>
      </header>

      <section className="py-9 sm:py-12">
        <p className="text-[10px] font-bold tracking-[.2em] text-emerald-800">САНХҮҮГИЙН ТОЙМ</p>
        <h1 className="mt-2 max-w-2xl font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Мөнгөө мэд, зорилгоо биелүүл.</h1>
        <p className="mt-2 text-sm text-slate-500">Өнөөдрийн бүртгэл тань маргаашийн зөв төлөвлөгөө болно.</p>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Санхүүгийн тойм">
        <SummaryCard title="Одоогийн үлдэгдэл" amount={formatAmount(totals.income - totals.expense)} featured note="Нийт орлогоос нийт зарлагыг хасав" />
        <SummaryCard title="Нийт орлого" amount={formatAmount(totals.income)} note="Бүртгэсэн бүх орлого" symbol="↗" />
        <SummaryCard title="Нийт зарлага" amount={formatAmount(totals.expense)} note="Бүртгэсэн бүх зарлага" symbol="↙" />
      </section>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[.82fr_1.5fr]">
        <section className="panel">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <p className="eyebrow">ШИНЭ БҮРТГЭЛ</p>
              <h2 className="font-display text-lg font-bold">Гүйлгээ нэмэх</h2>
            </div>
            <span className="grid size-9 place-items-center rounded-xl bg-emerald-800 text-xl text-white" aria-hidden="true">＋</span>
          </div>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <label className="block text-xs font-semibold text-slate-700" htmlFor="description">Тайлбар</label>
            <input className="field -mt-2" id="description" name="description" maxLength="80" placeholder="Жишээ нь: Цалингийн орлого" required />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-2 block text-xs font-semibold text-slate-700" htmlFor="amount">Дүн (₮)</label>
                <input className="field" id="amount" name="amount" type="number" min="1" max="9007199254740991" step="1" inputMode="numeric" placeholder="0" required />
              </div>
              <div>
                <label className="mb-2 block text-xs font-semibold text-slate-700" htmlFor="type">Төрөл</label>
                <select className="field" id="type" value={type} onChange={(event) => setType(event.target.value)}>
                  <option value="expense">Зарлага</option>
                  <option value="income">Орлого</option>
                </select>
              </div>
            </div>
            <div>
              <label className="mb-2 block text-xs font-semibold text-slate-700" htmlFor="category">Ангилал</label>
              <select className="field" id="category" name="category">
                {categories[type].map((category) => <option key={category}>{category}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-2 block text-xs font-semibold text-slate-700" htmlFor="date">Огноо</label>
              <input className="field" id="date" name="date" type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
            </div>
            <button className="primary-button w-full" type="submit">Бүртгэл нэмэх <span aria-hidden="true">→</span></button>
          </form>
          {message && <p className={`mt-3 text-xs ${isError ? "text-rose-700" : "text-emerald-800"}`} role="status">{message}</p>}
        </section>

        <section className="panel">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="eyebrow">ТҮҮХ</p>
              <h2 className="font-display text-lg font-bold">Сүүлийн бүртгэлүүд</h2>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1.5 text-[10px] text-slate-600">{transactions.length} бүртгэл</span>
          </div>
          {transactionsLoading ? (
            <p className="py-10 text-center text-sm text-slate-500">Бүртгэлүүдийг ачаалж байна...</p>
          ) : transactions.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">Одоогоор бүртгэл алга. Эхний гүйлгээгээ нэмээрэй.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {transactions.map((transaction) => (
                <article className="grid min-h-[68px] grid-cols-[38px_minmax(0,1fr)_auto_28px] items-center gap-3" key={transaction.id}>
                  <span className={`grid size-[38px] place-items-center rounded-xl text-base ${transaction.type === "income" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-600"}`} aria-hidden="true">
                    {transaction.type === "income" ? "↗" : "↙"}
                  </span>
                  <div className="min-w-0">
                    <strong className="block truncate text-xs font-semibold">{transaction.description}</strong>
                    <span className="mt-1 block text-[10px] text-slate-400">{transaction.category} · {formatDate(transaction.date)}</span>
                  </div>
                  <div className="text-right">
                    <strong className={`block whitespace-nowrap text-xs ${transaction.type === "income" ? "text-emerald-700" : "text-slate-800"}`}>
                      {transaction.type === "income" ? "+" : "−"}{formatAmount(transaction.amount)}
                    </strong>
                    <span className="mt-1 block text-[10px] text-slate-400">{transaction.type === "income" ? "Орлого" : "Зарлага"}</span>
                  </div>
                  <button
                    className="grid size-7 place-items-center rounded-md text-lg text-slate-400 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-2 focus-visible:outline-emerald-700"
                    type="button"
                    aria-label={`${transaction.description} бүртгэлийг устгах`}
                    onClick={() => handleDelete(transaction.id)}
                  >×</button>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      <footer className="py-7 text-center text-[10px] text-slate-400">Таны санхүүгийн мэдээлэл нэвтэрсэн дансанд тань хадгалагдана.</footer>
    </main>
  );
}

function SummaryCard({ title, amount, note, featured = false, symbol }) {
  return (
    <article className={`rounded-2xl border p-5 shadow-card ${featured ? "border-emerald-900 bg-gradient-to-br from-emerald-800 to-emerald-950 text-white" : "border-slate-200 bg-white"}`}>
      <p className={`mb-4 flex items-center gap-2 text-xs font-semibold ${featured ? "text-white/70" : "text-slate-500"}`}>
        {symbol && <span className={`grid size-5 place-items-center rounded-md ${symbol === "↗" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-600"}`}>{symbol}</span>}
        {title}
      </p>
      <strong className="block font-display text-2xl font-extrabold tracking-tight">{amount}</strong>
      <span className={`mt-1 block text-[10px] ${featured ? "text-white/60" : "text-slate-400"}`}>{note}</span>
    </article>
  );
}

function toClientTransaction(row) {
  return {
    id: row.id,
    description: row.description,
    amount: Number(row.amount),
    type: row.transaction_type,
    category: row.category,
    date: row.transaction_date,
  };
}
