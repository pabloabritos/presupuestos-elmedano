// Guarda y lee los datos: en Firebase si está configurado, o en este navegador si no.
import { firebaseConfig } from './firebase-config.js';
const V = 'https://www.gstatic.com/firebasejs/12.6.0/';
const COLECCIONES = ['presupuestos', 'cobros', 'clientes', 'config'];

export async function abrir({ alCambiar, alUsuario, alError }) {
  if (!firebaseConfig) return local(alCambiar);
  const [{ initializeApp }, A, F] = await Promise.all(
    ['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js'].map(f => import(V + f)));
  const app = initializeApp(firebaseConfig);
  const auth = A.getAuth(app);
  const db = F.initializeFirestore(app, {
    localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  let cortar = [];
  A.onAuthStateChanged(auth, u => {
    cortar.forEach(f => f()); cortar = [];
    alUsuario(u && u.email);
    if (u) cortar = COLECCIONES.map(c => F.onSnapshot(F.collection(db, c),
      s => {
        if (s.empty && s.metadata.fromCache) return; // sin conexión y sin nada guardado: todavía no se sabe qué hay
        alCambiar(c, Object.fromEntries(s.docs.map(d => [d.id, d.data()])));
      }, alError));
  });
  return {
    modo: 'nube',
    guardar: (c, id, datos) => F.setDoc(F.doc(db, c, id), datos),
    borrar: (c, id) => F.deleteDoc(F.doc(db, c, id)),
    entrar: () => A.signInWithPopup(auth, new A.GoogleAuthProvider()),
    salir: () => A.signOut(auth),
  };
}

function local(alCambiar) {
  const leer = c => JSON.parse(localStorage.getItem('em:' + c) || '{}');
  const escribir = (c, d) => { localStorage.setItem('em:' + c, JSON.stringify(d)); alCambiar(c, d); };
  COLECCIONES.forEach(c => alCambiar(c, leer(c)));
  return {
    modo: 'local',
    guardar: async (c, id, datos) => escribir(c, { ...leer(c), [id]: datos }),
    borrar: async (c, id) => { const d = leer(c); delete d[id]; escribir(c, d); },
  };
}
