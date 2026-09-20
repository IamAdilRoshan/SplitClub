# SplitSmart App

Build a zero-friction restaurant bill-splitting app called "SplitClub" using React, Tailwind CSS, and Lucide icons. 
Theme: Sleek Dark Mode (Background: #090B0E, Cards: #12161F with border-white/10, Neon Teal: #00F5D4 for active items, Neon Pink: #FF0054 for errors/locks).

Implement three distinct screens with clean navigation:

1. Landing View (`/`):
   - Hero header: "SplitClub — Split the feast, not the friendship."
   - Button 1: "Create New Bill (Host)" -> Opens `/create`.
   - Button 2: "Join Bill (Guest)" -> Opens a modal with:
     * A text input: "Enter 6-digit Room Code"
     * A "Scan Table QR" button (uses the HTML5 camera scanner or simulates a scan).
     * Once entered, redirects to `/bill/[code]`.

2. Host Creation Screen (`/create`):
   - Starts 100% EMPTY (no mock data).
   - Form fields:
     * Restaurant Name (e.g., "Empire Restaurant")
     * Host UPI ID (e.g., "name@okhdfcbank")
     * Add Dish Line: Item Name, Price, and Portion Count (Default: 1, or toggle to 4 quarters for dishes like Mandi).
     * "Snap Receipt" button placeholder.
   - Button: "Launch Bill & Generate QR" -> Generates a dynamic 6-digit Room Code and opens the Host Live Dashboard.

3. Guest Bill View (`/bill/[code]`):
   - First-time visit: Modal asks "What's your name?" (guests enter their own name; DO NOT hardcode Rahul/Arjun).
   - Shows empty or host-created dishes only.
   - Fractional dish card: 4 interactive slots. Tapping claims 1/4 and displays the guest's own entered name.
   - Sticky bottom dock: Shows the guest's food subtotal + proportionate GST.
   - "Pay via UPI" button: triggers `upi://pay?pa={host_upi}&am={total}&cu=INR`.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://splitclub.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/ed9dff98-9c81-4b1f-b9d7-0b30721551b4).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
