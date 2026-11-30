# RacikIlmu on Oracle Cloud Always Free

> **Deprecated (2026-11-30).** No Always Free Arm capacity was available, so this route is not used. Videos for the hosted
> copy will be made on the lecturer's own computer (`docs/LOCAL_RENDER_SPEC.md`). The files stay for reference.

Why: Render's free plan (512 MB, 0.1 CPU, sleeps after 15 minutes) cannot make videos. Oracle's Always Free
Arm VM (2 cores and 12 GB memory in 2026) can, and its disk keeps the courses.

Oracle's menus change from time to time; the names below may differ slightly.

## 1. Create the VM (Oracle console)

1. Sign up at <https://cloud.oracle.com> (Free Tier). Oracle checks a card with a small temporary hold
   (credit card, or a debit card that works like one; not prepaid or virtual cards). Always Free resources are not charged.
   The **home region** cannot be changed later: pick one near your users (for example Singapore).
2. **Compute → Instances → Create instance**
   - Image: **Canonical Ubuntu 24.04** (or 22.04)
   - Shape: **Ampere → VM.Standard.A1.Flex**, **2 OCPU and 12 GB** (the whole Always Free Arm allowance in 2026).
     Do not choose more: Oracle cut the free limit from 4 OCPU / 24 GB and disables larger free instances.
     - "Out of capacity": try another availability domain, or again later.
   - Create it in your **home region**: Always Free instances only exist there.
   - Networking: a new virtual cloud network with a **public subnet**, and **assign a public IPv4 address**
   - SSH keys: **Generate a key pair for me** → **Save private key** (keep this file safe, never put it in the repo)
   - Boot volume: the default (about 47 GB) is fine
3. Open the web ports: on the instance page open the **subnet → Security List (Default Security List) →
   Add Ingress Rules**. Add two rules with Source CIDR `0.0.0.0/0`, IP protocol TCP, destination port `80`,
   then the same for `443`.
4. Copy the instance's **Public IP address**.

## 2. Install the app (one command)

From Windows PowerShell (first make the key file private, or SSH refuses it):

```powershell
icacls "C:\path\to\ssh-key.key" /inheritance:r /grant:r "$($env:USERNAME):(R)"
ssh -i "C:\path\to\ssh-key.key" ubuntu@<public-ip>
```

On the VM:

```bash
curl -fsSL https://raw.githubusercontent.com/FaldyMaul/racikilmu-app/main/deploy/oracle/setup.sh | sudo bash
```

It asks for the keys: FAL_KEY, the test password, optional prices, and the R2 bucket settings. Use the R2 bucket:
the app then brings back the courses from Render and the presenter clips, and keeps a backup there.
The keys are stored only in `/opt/racikilmu/app.env` on the VM (root-only).

At the end it prints the address, for example `https://racikilmu.203-0-113-7.sslip.io`. sslip.io is a free name
service that points that name to your VM's IP address; Caddy gets the HTTPS certificate by itself.

## 3. Switch off Render

When the new address works and shows your courses, **suspend the Render service** (Render → racikilmu →
Settings → Suspend). Two servers writing to the same bucket would overwrite each other's changes.

## Everyday use

- **Updates:** every 5 minutes the VM checks GitHub `main` and rebuilds when it changed (`update.sh`). It waits while a
  video is being made. Force one: `sudo /opt/racikilmu/app/deploy/oracle/update.sh --force`
- **Logs:** `sudo docker compose -f /opt/racikilmu/app/deploy/oracle/docker-compose.yml logs -f app`
- **Change keys:** run the setup command again with `| sudo bash -s -- --reconfigure`
- **Data:** `/opt/racikilmu/data` on the VM disk, mirrored to R2 when the bucket is set.

## Things to know

- Oracle may **reclaim idle Always Free VMs**: idle means CPU, network and (for Arm) memory use all below 20%
  (95th percentile) over 7 days. A test app is idle most of the time, so expect this. Oracle's community answers say
  upgrading to **Pay As You Go** prevents it; Oracle "doesn't charge for Always Free resources after you upgrade, and
  will only charge you for resource usage above the Always Free limits". On Pay As You Go, stay inside the limits
  (2 OCPU, 12 GB, 200 GB of disk in total, home region only), or Oracle bills the card.
  The R2 backup keeps the courses either way.
- After the 30-day / US$300 trial ends, only Always Free resources keep running. Accounts left unused for 30 days or
  more may be treated as abandoned.
- Keep the SSH private key and `/opt/racikilmu/app.env` private. Neither belongs in the repo.
