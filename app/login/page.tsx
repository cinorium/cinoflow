"use client";
import { useState } from "react";
import { Form } from "@/components/ui";
import { configured, supabase } from "@/lib/supabase/client";

export default function Login() {
  const [error, setError] = useState("");
  return (
    <main className="min-h-dvh grid place-items-center p-4">
      <div className="card p-6 w-full max-w-sm">
        <h1 className="text-2xl font-semibold">CinoFlow</h1>
        <p className="text-muted text-sm mb-4">Your Business Growth Workspace</p>
        {!configured ? (
          <p role="alert" className="text-sm">Supabase is not configured. Set <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>, then rebuild.</p>
        ) : (
          <Form
            submit="Sign in"
            onCancel={undefined}
            fields={[{ name: "email", type: "email", required: true, wide: true }]}
            onSubmit={async ({ email }) => {
              setError("");
              const password = (document.getElementById("password") as HTMLInputElement).value;
              const { error } = await supabase().auth.signInWithPassword({ email, password });
              if (error) {
                setError(error.message);
                return false;
              }
              location.replace("/");
              return false;
            }}
          >
            <label className="block text-sm sm:col-span-2">
              <span className="text-muted">Password *</span>
              <input id="password" type="password" required autoComplete="current-password" className="input" />
            </label>
            {error && <p role="alert" className="text-red-600 text-sm sm:col-span-2">{error}</p>}
          </Form>
        )}
      </div>
    </main>
  );
}
