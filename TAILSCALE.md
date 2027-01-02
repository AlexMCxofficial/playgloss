# Apply for the free PlayGloss relay over Tailscale

PlayGloss Contributors operate a private WebSocket relay for Internet games. Access is limited to people we authorize through Tailscale. As the game host, you still control your room invitations and approvals. **The host and every guest need access.** Only the host enters a service address.

**By using this service, you agree to the [Terms of Use for Signaling](TERMSOFUSEFORSIGNALING.md).**

| | Use defaults | PlayGloss over Tailscale |
| --- | --- | --- |
| Who carries the game traffic? | Cloudflare | The PlayGloss Contributors’ relay |
| What does each player need? | Internet access and PlayGloss | Internet access, PlayGloss, a Tailscale connection and permission to reach the relay |
| What does the host share? | A normal PlayGloss room link or QR code | The same kind of room link or QR code |
| What needs to stay online? | The host’s app or tab and the shared service | The host’s app or tab and our relay computer |

## What changes for privacy?

The game still runs in the app or at [playgloss.pages.dev](https://playgloss.pages.dev/). Cloudflare can see requests to load that website. With the private option, the game messages travel through our relay instead of the shared Cloudflare Worker. Both options encrypt game messages and keep the other players’ network addresses out of the game.

Our relay computer can see Tailscale addresses, connection times and traffic sizes. We need your email for the invitation and can see account information when you accept a share. Tailscale and network administrators may also see connection details, including public addresses. A virtual address does not make you anonymous. We do not add trackers, collect gameplay analytics or save game transcripts on the relay. Read the [privacy notice](PRIVACY.md) and [Tailscale sharing guide](https://tailscale.com/docs/features/sharing).

## Request access

You need a reliable Internet connection, a non-temporary email address and a compatible Windows, Linux, macOS, Android or iOS device. [Download Tailscale from Tailscale Inc.](https://tailscale.com/download)

1. Email [playgloss@protonmail.com](mailto:playgloss@protonmail.com) from an address you can keep using. Adapt the message below. Do not send passwords, room links or authentication keys.
2. We will respond within **90 days**. If approved, you will receive an invitation to the shared relay computer.
3. Open the invitation and accept it with the Tailscale account you plan to use. Please use the account associated with your application email. Tailscale requires an owner, admin or IT admin to accept a machine share. If you use a managed account, ask your administrator for help.
4. Install Tailscale, sign in with that account and connect. Keep it connected during the game. Each guest needs access too. A game link cannot grant it.

**Sample email**

> **Subject** · PlayGloss relay access request
>
> Hello PlayGloss Contributors,
>
> I would like to use the free PlayGloss relay over Tailscale. Please send an invitation to name@example.com.
>
> Thank you!

## Host a game

1. Open PlayGloss 0.4.1 or later in the app or at [playgloss.pages.dev](https://playgloss.pages.dev/).
2. In **Settings**, enable **Advanced Mode**. Under **Internet hosting**, paste the address below into **Internet service** and select **Save**.

   ```text
   wss://playgloss.tail99f1a1.ts.net/relay
   ```

3. Choose **Play → Online → Host a game**. In the app, set **Connection** to **Internet**.
4. Adjust the game mode, timing, colors, teams and advanced rules as desired. Select **Host a game**.
5. Share the full room link or QR code privately. Keep the host tab or app open. Approve guests if required and start the game.

## Join a game

1. With Tailscale connected, open the host’s room link. Alternatively, choose **Play → Online → Join a game** and paste the link, upload a QR image or scan the code on a supported Android device.
2. Enter your name, choose **Join** and enter the room password if prompted. Wait for approval if the host requires it. In Traditional mode, take an open seat if one hasn’t been assigned to you.

## Limits and troubleshooting

- This service uses WebSockets. It does not provide TURN credentials for WebRTC.
- The service address belongs in the host’s settings. Opening it as a homepage will not start a game.
- If prompted, allow local network access for the PlayGloss site. If a room fails, check that everyone has accepted the machine share and is connected to Tailscale.
- Speed and latency vary by location. If our relay is offline, the host can choose **Use defaults → Save** and create a new room. Send the new invite to everyone. Rooms never switch services automatically.
- Report bugs through [GitHub Issues](https://github.com/AlexMCxofficial/playgloss/issues). Remove private details first. Follow the [security policy](SECURITY.md) for security reports.

Copyright © 2026-2027 PlayGloss Contributors

PlayGloss is independent of Cloudflare, Tailscale Inc. and other third parties. They do not sponsor or endorse PlayGloss.