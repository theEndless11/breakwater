# Breakwater

Open **index.html** in Chrome or Edge with WebGL. Press Enter to start **Operation Night Watch**. The hospital’s replacement generator is missing at sea. Restore the radio, retake the aircraft carrier Kestrel, fly out to rescue her engineers, steer her back to port and escort the hospital truck. Each completed chapter leads into the next after a 12-second briefing. Press Enter to leave early or choose **Stay at briefing** to take a break. H opens the controls at a briefing and Esc pauses solo play.

## Getting to the carrier

Follow the mint arrows to the market and press E at the radio. Follow the new route to Transit and press E again. Stay within 12 m of the relay until the 15-second upload completes. The timer pauses if you move too far away. Head to the helicopter at North Pier and press E in the pickup zone to board. You can bypass patrols along the way.

Hold Tab on foot to slow the action and see a north-up overview. The white triangle is your position and the green diamond marks the current destination. Release Tab to return to the rotating local map.

The story saves at each completed chapter in this browser when local storage is available. A failed attempt restarts the current chapter. Each case recovered on the street adds one supply on deck. Capturing the bridge at 65% health or better removes one drone from the rescue. Returning at 60% aircraft health or better gives you ten extra seconds in the channel. The condition of Kestrel determines how many extra supplies reach the truck.

Choose **Single missions** for practice or the other scenarios. Left and right change roles, up and down browse missions, and Enter deploys. **Story / Night Watch** returns to the saved checkpoint. Recruit, Regular and Veteran difficulties are available for solo play.

## Carrier controls

Choose **Single missions → Navy → Hostile Deck** to start on the carrier. Press E at the power and communications terminals in either order. Secure the bridge station beside the tower and press E again.

In **Take the Helm**, approach the bridge station and press E once the area is clear. W increases throttle and S reduces it. A and D steer. C switches between bridge and chase cameras. Guide the ship between each pair of buoys before time runs out. Missing a gate costs 40% hull.

## Other controls

In every on-foot chapter, press **2** for the Northstar sniper rifle and **1** for the standard rifle. Hold right mouse for the scope or sight. Hold **Z** or **X** to peek left or right. Each weapon keeps its own ammunition when you switch. Cyan supply cases replenish both.

In the helicopter, point the mouse and click or hold the left button to fire manually. Hold the right button to zoom the gunner view. Space still fires at a locked drone. Both controls share cannon ammunition and heat.

In **Last Light**, press **G** to take the door gun. The copilot flies to the ferry, picks up the engineers and returns to base while you defend the helicopter. Scan with WASD, recenter with C and press X to jam incoming fire. Press G again to take the controls at any point.

Watch for a red circle with a countdown. Hold **Q** or **E** until you see **Evaded**, then release. The copilot responds to those keys even while you’re using the door gun. You can also click the missile to intercept it or use **X** if the jammer is ready. Space only targets drones. Expect two shorter warnings on the return flight.

For a manual rescue, press **M** to check the route, then follow the green beacon to the ferry’s helipad. Within 48 m, hold B to brake and descend. Stay below 56 m and under 47 km/h for four uninterrupted seconds. The winch camera shows both engineers and the transfer progress. Once they’re aboard, the route switches to the blue depot. Repeat the hover there to unload the crew and unlock the helm.

The ground map shows the objective in green, supplies in cyan and spotted contacts in orange. Walk over a cyan case for ammunition and one supply. G spends a supply to deploy smoke for eight seconds. F spends one to restore health and repair the truck if it is within 8 m.

**Ground** — Move with WASD. Look with the mouse or arrow keys. Click or press Space to fire, use right mouse to aim, R to reload, Q to scan, Shift to sprint, C to crouch and E to interact. Click the game to recapture the cursor.

**Submarine** — W and S control thrust, A and D steer, R ascends and F dives. Hold Shift for silent running. E emits a sonar ping that can attract hunters. X deploys a decoy and Space sends a short-range pulse. Hold position close to each recorder for about two seconds.

**Air** — Launch from the pad. Enter or a movement key skips the takeoff. Move during the warning countdown or press X to jam an incoming attack.

## Two pilots

1. On one Windows PC with Node.js 22 installed, double-click **Play Co-op.cmd**. For two devices, select the connection for your trusted private Wi-Fi or Ethernet network. For a trial on one computer, choose **This PC only** and use two visible browser windows.
2. Open the address printed in the launcher on both devices. Only the host needs the game files and Node.js.
3. The lead pilot selects **Co-op**, picks a mission and clicks **Create room**. Give the second pilot the six-character room code.
4. The second pilot selects **Co-op**, enters the code and clicks **Join**. When both pilots are ready, the lead clicks **Deploy together**.

Leave the server window open. Keep the lead pilot's game visible, since that browser runs the world simulation. Esc opens a leave prompt while the mission keeps running. Closing the room ends the session for both players. Stop the server with Ctrl+C.

The room server is intended for friends on a trusted network. It uses plain HTTP and temporary rooms. No public matchmaking or internet hosting is included. A local session is also available with `node server.cjs` at `http://127.0.0.1:8080/`.

## Flying together

P marks the locked contact or a point ahead for your partner. M toggles the dispatch map. Cyan marks your wingmate and gold marks their ping. Both pilots share hull health and can repair it by holding B over the blue depot. Fuel, ammunition and weapon heat are individual. Either pilot running out of fuel ends the mission.

## Campaign

| Mission | Players | Objective |
| --- | --- | --- |
| Broken Signal | 1 | Recover a radio, restore the relay, defend it and board the helicopter. |
| Hostile Deck | 1 | Retake Kestrel’s flight deck and capture the bridge. |
| Take the Helm | 1 | Get to the bridge and pilot Kestrel through the channel. |
| Hollow Sound | 1 | Recover both recorders in either order and escape the underwater canyon. |
| Iron Crossing | 1 | Escort a relief truck past three checkpoints. |
| Deep Passage | 1 | Escort Kestrel to the tunnel. Hold Shift within 24 m to repair her. |
| Silent Meridian | 1–2 | Intercept two patrols. Watch for contacts on both flanks. |
| Narrow Passage | 1–2 | Escort the ship through a night storm. |
| Last Light | 1 | Pick up the stranded crew and return to base. |
| Cold Chain | 1 | Supply the islands and bring the passengers home. |
| Black Tide | 1–2 | Clear 20 drones across five waves. Use each 10-second break to service the aircraft. |

## Tests

Run `node check.cjs` for solo mission and viewer checks, and `node check.cjs --coop` for a two-window test with a temporary loopback server. The checks use Chrome in an isolated temporary profile and print screenshot paths. Set CHROME_PATH if Chrome is installed elsewhere.

Three.js and Barlow Condensed are bundled with their license files.
