import { useEffect } from "react";

const UPDATED = "23 December 2026";

const SECTIONS = [
  ["accounts", "Accounts"],
  ["personal-data", "Personal data"],
  ["messages", "Chat messages"],
  ["files", "Photos, voice notes, and files"],
  ["calls", "Voice and video calls"],
  ["notifications", "Notifications"],
  ["sharing", "Data sharing"],
  ["security", "Data security"],
  ["retention", "Data retention"],
  ["rights", "Your choices"],
  ["contact", "Contact"],
];

export default function PrivacyPolicy() {
  useEffect(() => {
    const previous = document.title;
    document.title = "Privacy Policy — SwapAp";
    return () => {
      document.title = previous;
    };
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800" lang="en">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
          <p className="text-sm font-semibold text-teal-700">Wifaq School</p>
          <h1 className="mt-2 text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">Privacy Policy</h1>
          <p className="mt-3 text-base text-slate-600 leading-relaxed">
            This policy describes the SwapAp mobile app (<span className="whitespace-nowrap">com.wifaqschool.swapap</span>).
            The app is for people who already have a Wifaq School account. It uses the same school chat service as the school system at{" "}
            <a className="text-teal-800 underline underline-offset-2 hover:text-teal-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded-sm" href="https://newsms.wifaqschool.com">newsms.wifaqschool.com</a>.
          </p>
          <p className="mt-3 text-sm text-slate-500">Last updated {UPDATED}</p>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
        <nav aria-label="On this page" className="mb-10 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <p className="text-sm font-semibold text-slate-900">On this page</p>
          <ol className="mt-3 grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
            {SECTIONS.map(([id, label], index) => (
              <li key={id}>
                <a className="text-teal-800 underline underline-offset-2 hover:text-teal-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded-sm" href={`#${id}`}>
                  {index + 1}. {label}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="space-y-10 text-[15px] leading-7">
          <Section id="accounts" title="Accounts">
            <p>
              The app does not create accounts and does not offer public registration. The school creates the account and gives you the email address and password you use to sign in.
            </p>
            <p>
              Signing in sends that email and password to the school server at <Code>https://backend.wifaqschool.com</Code> over HTTPS. The server returns a sign-in token and your account details. If you leave “Remember me” on, the app stores that token and those details in the phone’s secure storage so you stay signed in after the app is closed. If you leave it off, the app does not keep that copy in secure storage.
            </p>
            <p>
              Signing out tells the school server you are offline, asks it to end the session, deletes the saved sign-in from this phone, and asks the server to forget this phone’s notification token.
            </p>
            <p>
              The app has no button that deletes the school account. The school opens and closes accounts in the school system.
            </p>
          </Section>

          <Section id="personal-data" title="Personal data">
            <p>While you are signed in, the app shows information the school account already holds, including:</p>
            <ul className="list-disc ps-5 space-y-1">
              <li>your name, email address, and role</li>
              <li>a profile photo, when the school account has one</li>
              <li>whether you appear online, and the last time the chat recorded you as seen</li>
            </ul>
            <p>
              The people list searches school accounts by name, role, or email. It does not read the address book on your phone. The app does not use an advertising identifier, and it does not read your phone’s GPS location. Sending a map location from the mobile app is not available.
            </p>
          </Section>

          <Section id="messages" title="Chat messages">
            <p>
              Text you send is stored on the school server and shown to the other people in that direct chat or group. A message can include a reply, a forward, an edit of your own text, an emoji reaction, a tag, and an “immediate attention” mark. The app also records when a message is delivered, and when it is read while that conversation is open.
            </p>
            <p>
              A “typing” notice is sent live to the people in the open conversation. It is not saved as a chat message.
            </p>
            <p>
              You can delete your own message. The chat then shows it as deleted. That action marks the message deleted in the database; it does not immediately erase the database row. You can edit only your own messages.
            </p>
            <p>
              If you turn on Email while sending, the school system also emails the other people in the conversation at the address on their school account. The email includes the sender’s name and email, the conversation name when it is a group, and a text preview of the message (up to about 400 characters). People with no email address are skipped. The message is still stored in chat either way.
            </p>
          </Section>

          <Section id="files" title="Photos, voice notes, and files">
            <p>
              You choose a photo, video, voice note, or other file to attach. On Android the app uses the system picker. It does not request ongoing access to your photo library.
            </p>
            <p>
              A voice note is recorded with the microphone after you allow that permission, then uploaded as an audio file on the message. The microphone is also used for calls, described below. The camera is requested when you start or accept a video call.
            </p>
            <p>
              Files are stored on the school server, with the original file name, type, and size. Images, common office documents, PDF, text, CSV, ZIP, and common audio and video types are stored so they can be previewed in chat. Their address includes a random folder name so it is not meant to be guessed; anyone who has that address can open the file. Other file types are stored privately and are downloaded only through a signed link.
            </p>
          </Section>

          <Section id="calls" title="Voice and video calls">
            <p>
              Audio and video use WebRTC. The sound and picture are sent between the devices on the call. They are not stored by the school chat server, and the server does not keep a recording of the call.
            </p>
            <p>
              The short messages that set up the call — the ring, the answer, and the network details needed to connect — pass through the school server. Those signals are kept for at most two minutes and then deleted. A ring can also be sent through the school’s live chat server at <Code>chat.wifaqschool.com</Code> over HTTPS.
            </p>
            <p>
              To find a network path, the app uses the ICE servers the school API returns. Today those are Google’s public STUN servers, <Code>stun.stun.l.google.com:19302</Code> and <Code>stun:stun1.l.google.com:19302</Code>. The API reports that no relay (TURN) server is configured. Your network address can be seen by that STUN service and by the other person on the call.
            </p>
            <p>
              Chat messages are not end-to-end encrypted. They are stored on the school server so the people in the conversation, and the school system, can read them.
            </p>
          </Section>

          <Section id="notifications" title="Notifications">
            <p>
              After you are signed in, the app asks permission to show notifications. If you allow them, it obtains an Expo push token and sends that token to the school server, together with the phone platform (Android or iOS) and the notification sound you chose in the app. The server stores the token against your user account. One token belongs to one phone; signing in on a shared phone moves that token to the account that signed in.
            </p>
            <p>
              When a message is sent to you, the school server sends Expo’s push service at <Code>https://exp.host/--/api/v2/push/send</Code> the sender’s name, the group name when there is one, a short excerpt of the message (up to about 140 characters), and the conversation and message identifiers. Expo delivers that alert to the phone. Signing out deletes this phone’s token from the school server. You can also mute a conversation inside the app, or turn notifications off in the phone settings.
            </p>
          </Section>

          <Section id="sharing" title="Data sharing">
            <p>The app does not show advertisements and does not sell personal information. Information is shared only as the features above require:</p>
            <ul className="list-disc ps-5 space-y-1">
              <li>the school server at <Code>backend.wifaqschool.com</Code>, which stores the account, chat, files, presence, and push token</li>
              <li>the other people in a conversation, who can read its messages and open its files</li>
              <li>school staff who administer the school system</li>
              <li>Expo’s push service, when you allow notifications</li>
              <li>Google’s STUN service, during a voice or video call</li>
              <li>the school’s email sending, when a sender turns on Email for a message</li>
            </ul>
          </Section>

          <Section id="security" title="Data security">
            <p>
              The app talks to the school API over HTTPS. On the phone, a remembered sign-in is kept in the device secure storage. Common chat files are stored for preview behind a random folder name. Other files use private storage and a signed download link.
            </p>
            <p>
              Chat messages are stored in the school database so the people in the conversation, and the school system, can read them. A person who obtains a preview file’s address can open that file.
            </p>
          </Section>

          <Section id="retention" title="Data retention">
            <p>
              The app does not set an automatic expiry for accounts, messages, or files. They remain in the school system while that account and conversation exist. A message you delete stays marked deleted rather than being wiped immediately. Call setup signals are removed after two minutes. This phone’s notification token is removed when you sign out.
            </p>
            <p>
              Signing out of the app does not delete your messages or your school account.
            </p>
          </Section>

          <Section id="rights" title="Your choices">
            <p>You can:</p>
            <ul className="list-disc ps-5 space-y-1">
              <li>sign out, which removes the saved login from this phone and this phone’s notification token from the server</li>
              <li>turn off notifications, the microphone, or the camera in the phone settings</li>
              <li>mute a conversation, edit your own text, or delete your own messages in the chat</li>
              <li>ask the school to correct or close your school account</li>
            </ul>
            <p>
              Because the app does not create the account, a request to see, correct, or close it is handled by the school, not by a control inside the app. Use the contact details below.
            </p>
            <p>
              Only a person with a school-issued account can sign in. The school decides who receives an account.
            </p>
          </Section>

          <Section id="contact" title="Contact">
            <p>
              Wifaq School is responsible for the Wifaq Chat app and the school system it connects to. To ask about this policy or about your school account, contact:
            </p>
            <address className="not-italic rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <p className="font-semibold text-slate-900">Wifaq School</p>
              <p className="mt-1">
                <a className="text-teal-800 underline underline-offset-2 hover:text-teal-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded-sm" href="mailto:info@wifaqschool.com">info@wifaqschool.com</a>
              </p>
              <p>
                <a className="text-teal-800 underline underline-offset-2 hover:text-teal-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded-sm" href="https://wifaqschool.com">wifaqschool.com</a>
              </p>
            </address>
            <p>
              If the app’s data practices change, this page will be updated. The date at the top is the date of the current text.
            </p>
          </Section>
        </div>
      </main>
    </div>
  );
}

function Section({ id, title, children }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-6 space-y-3">
      <h2 id={`${id}-title`} className="text-xl sm:text-2xl font-bold text-slate-900">{title}</h2>
      {children}
    </section>
  );
}

function Code({ children }) {
  return <span className="break-all font-medium text-slate-900">{children}</span>;
}
