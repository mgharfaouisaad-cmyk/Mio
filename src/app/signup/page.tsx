"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function SignupPage() {
  const [fullName,setFullName] = useState("");
  const [organization,setOrganization] = useState("");
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [confirmation,setConfirmation] = useState("");
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const [error,setError] = useState("");

  async function register(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setMessage("");
    if (password.length < 8) {
      setError("Le mot de passe doit contenir au moins 8 caractères.");
      return;
    }
    if (password !== confirmation) {
      setError("Les deux mots de passe ne correspondent pas.");
      return;
    }
    setBusy(true);
    try {
      const supabase = createClient();
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          emailRedirectTo: window.location.origin,
          data: {
            full_name: fullName.trim(),
            organization_name: organization.trim()
          }
        }
      });
      if (signUpError) throw signUpError;
      if (data.session) {
        window.location.assign("/mio");
        return;
      }
      setMessage("Ton compte Mio est prêt à être activé. Consulte ta boîte e-mail pour confirmer ton adresse, puis connecte-toi à Mio.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "La création du compte a échoué. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="shell">
    <header className="topbar">
      <Link className="brand" href="/"><span className="brandmark">G</span><span>MIO</span></Link>
      <span className="topnote">Créer un compte Mio</span>
      <Link className="status" href="/">Retour à l’accueil</Link>
    </header>
    <div className="eyebrow">MIO / Inscription</div>
    <section className="hero" style={{paddingBottom:20}}>
      <div>
        <h1>Créez votre <span>espace Mio.</span></h1>
        <p className="lead">Créez votre espace personnel pour retrouver vos projets, vos dossiers et votre mémoire de travail.</p>
      </div>
    </section>
    <form className="authcard" onSubmit={register}>
      <h2>Créer mon compte Mio</h2>
      <p>Ton compte donne accès à ton espace de travail Mio et à ta mémoire personnelle.</p>
      <label className="field" htmlFor="fullName">Nom complet</label>
      <input id="fullName" type="text" autoComplete="name" required maxLength={120} value={fullName} onChange={e=>setFullName(e.target.value)} placeholder="Votre nom et prénom"/>
      <label className="field" htmlFor="organization">Organisation</label>
      <input id="organization" type="text" autoComplete="organization" maxLength={160} required value={organization} onChange={e=>setOrganization(e.target.value)} placeholder="Nom de votre entreprise"/>
      <label className="field" htmlFor="email">Adresse e-mail professionnelle</label>
      <input id="email" type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="vous@entreprise.com"/>
      <label className="field" htmlFor="password">Mot de passe</label>
      <input id="password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={e=>setPassword(e.target.value)} placeholder="8 caractères minimum"/>
      <label className="field" htmlFor="confirmation">Confirmer le mot de passe</label>
      <input id="confirmation" type="password" autoComplete="new-password" minLength={8} required value={confirmation} onChange={e=>setConfirmation(e.target.value)} placeholder="Saisissez à nouveau le mot de passe"/>
      <button className="btn" disabled={busy}>{busy ? "Création du compte…" : "Créer mon compte"}</button>
      {error && <p className="message" role="alert">{error}</p>}
      {message && <p className="message" role="status">{message}</p>}
      <p style={{marginTop:18}}>Tu as déjà un compte ? <Link href="/" style={{color:"var(--accent)",fontWeight:700}}>Se connecter à Mio</Link></p>
    </form>
    <footer className="footer"><span>MIO · COMPAGNON DE TRAVAIL</span><span>Inscription sécurisée · Mémoire personnelle</span></footer>
  </main>;
}
