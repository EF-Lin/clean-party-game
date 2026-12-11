import { useState } from "react";
import { useConnection } from "../connection.ts";
import { ConnectionBar } from "../components/ConnectionBar.tsx";

const PW_KEY = "admin-password";

/** 管理畫面 —— 骨架：先輸入密碼 */
export function AdminApp() {
  const [password, setPassword] = useState(() => sessionStorage.getItem(PW_KEY) ?? "");
  const [submitted, setSubmitted] = useState(password !== "");

  if (!submitted) {
    return (
      <div className="page admin">
        <main className="center">
          <h1 className="title">管理員登入</h1>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sessionStorage.setItem(PW_KEY, password);
              setSubmitted(true);
            }}
          >
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="密碼"
              autoFocus
            />
            <button type="submit">進入</button>
          </form>
        </main>
      </div>
    );
  }

  return (
    <AdminConsole
      password={password}
      onLogout={() => {
        sessionStorage.removeItem(PW_KEY);
        setPassword("");
        setSubmitted(false);
      }}
    />
  );
}

function AdminConsole({ password, onLogout }: { password: string; onLogout: () => void }) {
  const { status, hello, authError } = useConnection("admin", { password });

  if (authError) {
    return (
      <div className="page admin">
        <main className="center">
          <p>{authError}</p>
          <button onClick={onLogout}>重新輸入</button>
        </main>
      </div>
    );
  }

  return (
    <div className="page admin">
      <ConnectionBar status={status} />
      <main className="center">
        <h1 className="title">管理台（施工中）</h1>
        {hello && <p>名單人數：{hello.playerCount}</p>}
        <button onClick={onLogout}>登出</button>
      </main>
    </div>
  );
}
