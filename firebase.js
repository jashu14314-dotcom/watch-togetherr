
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
  getAuth,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
  getDatabase
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js";

// Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyDW0w46CD_I_6fuXSdP4o-moGSXSEeJuGs",
  authDomain: "watchtogether-d7744.firebaseapp.com",
  projectId: "watchtogether-d7744",
  storageBucket: "watchtogether-d7744.firebasestorage.app",
  messagingSenderId: "73353402185",
  appId: "1:73353402185:web:470ec697c030213a8e6c98",
  measurementId: "G-9788Z8PZD7"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Authentication
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

// Realtime Database
export const db = getDatabase(
  app,
  "https://watchtogether-d7744-default-rtdb.asia-southeast1.firebasedatabase.app"
);

// Export authentication functions
export {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  onAuthStateChanged
};
