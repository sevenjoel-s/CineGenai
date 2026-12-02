import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  AppNotification,
  CharacterDoc,
  ContentReport,
  CreditTransaction,
  GenerationJob,
  MediaAsset,
  MovieComment,
  PlanId,
  Project,
  PublicMovie,
  SceneDoc,
  ScriptDoc,
  SupportTicket,
  TimelineDoc,
  UserPrivateAccount,
  UserProfile,
} from '../shared/types';

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export const ADMIN_EMAIL = 'sevenjoel326@gmail.com';

export async function ensureUserDocuments(user: User): Promise<{
  profile: UserProfile;
  privateAccount: UserPrivateAccount;
}> {
  const profilePath = `users/${user.uid}`;
  const privatePath = `users/${user.uid}/private/account`;

  try {
    const profileRef = doc(db, 'users', user.uid);
    const privateRef = doc(db, 'users', user.uid, 'private', 'account');
    const [profileSnap, privateSnap] = await Promise.all([
      getDoc(profileRef),
      getDoc(privateRef),
    ]);

    let profile: UserProfile;
    if (!profileSnap.exists()) {
      const newProfile = {
        uid: user.uid,
        displayName: (user.displayName || user.email?.split('@')[0] || 'Creator').slice(0, 80),
        photoURL: user.photoURL || '',
        bio: '',
        planId: 'free' as PlanId,
        creditsBalance: 150,
        storageUsedBytes: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(profileRef, newProfile);
      await setDoc(doc(db, 'creditTransactions', makeId('tx')), {
        id: makeId('tx'),
        userId: user.uid,
        type: 'grant',
        amount: 150,
        balanceAfter: 150,
        description: 'Welcome starter production credits',
        createdAt: serverTimestamp(),
      }).catch(() => {
        // Ignore if non-admin grant rule blocks client grant; initial balance is already 150
      });
      profile = { ...newProfile, createdAt: new Date(), updatedAt: new Date() };
    } else {
      profile = profileSnap.data() as UserProfile;
    }

    let privateAccount: UserPrivateAccount;
    if (!privateSnap.exists()) {
      const newPrivate = {
        uid: user.uid,
        email: user.email || '',
        role: 'creator' as const,
        subscriptionStatus: 'active' as const,
        billingCycle: 'monthly' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(privateRef, newPrivate);
      privateAccount = { ...newPrivate, createdAt: new Date(), updatedAt: new Date() };
    } else {
      privateAccount = privateSnap.data() as UserPrivateAccount;
    }

    return { profile, privateAccount };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, profilePath || privatePath);
  }
}

export async function updateUserProfileFields(
  uid: string,
  updates: { displayName: string; bio: string }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: updates.displayName.slice(0, 80),
      bio: updates.bio.slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// Projects
export async function listUserProjects(uid: string): Promise<Project[]> {
  const path = 'projects';
  try {
    const q = query(collection(db, 'projects'), where('ownerId', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Project)
      .sort((a, b) => {
        const ta = (a.updatedAt as { seconds?: number })?.seconds || 0;
        const tb = (b.updatedAt as { seconds?: number })?.seconds || 0;
        return tb - ta;
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createProject(
  uid: string,
  input: {
    title: string;
    prompt: string;
    genre: string;
    visualStyle: string;
    aspectRatio: Project['aspectRatio'];
    resolution: Project['resolution'];
    formatType: Project['formatType'];
    language: string;
  }
): Promise<Project> {
  const id = makeId('proj');
  const path = `projects/${id}`;
  try {
    const payload: Project = {
      id,
      ownerId: uid,
      title: input.title.slice(0, 160),
      tagline: '',
      prompt: input.prompt.slice(0, 4000),
      genre: input.genre,
      visualStyle: input.visualStyle,
      aspectRatio: input.aspectRatio,
      resolution: input.resolution,
      formatType: input.formatType,
      language: input.language,
      status: 'draft',
      visibility: 'private',
      posterUrl: '',
      finalVideoUrl: '',
      estimatedDurationSec: 45,
      synopsis: '',
      theme: '',
      conflict: '',
      actsSummary: '',
      posterPrompt: '',
      deletedAt: null,
      likesCount: 0,
      viewsCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'projects', id), payload);
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateProjectFields(
  projectId: string,
  fields: Partial<Project>
): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function duplicateProject(uid: string, source: Project): Promise<Project> {
  const newProj = await createProject(uid, {
    title: `${source.title} (Copy)`.slice(0, 160),
    prompt: source.prompt,
    genre: source.genre,
    visualStyle: source.visualStyle,
    aspectRatio: source.aspectRatio,
    resolution: source.resolution,
    formatType: source.formatType,
    language: source.language,
  });
  await updateProjectFields(newProj.id, {
    tagline: source.tagline || '',
    synopsis: source.synopsis || '',
    theme: source.theme || '',
    conflict: source.conflict || '',
    actsSummary: source.actsSummary || '',
    posterPrompt: source.posterPrompt || '',
    posterUrl: source.posterUrl || '',
  });
  return { ...newProj, title: `${source.title} (Copy)` };
}

export async function getProjectBundle(projectId: string, ownerId: string): Promise<{
  project: Project | null;
  script: ScriptDoc | null;
  characters: CharacterDoc[];
  scenes: SceneDoc[];
  timeline: TimelineDoc | null;
}> {
  const path = `projects/${projectId}`;
  try {
    const projSnap = await getDoc(doc(db, 'projects', projectId));
    if (!projSnap.exists()) {
      return { project: null, script: null, characters: [], scenes: [], timeline: null };
    }
    const project = projSnap.data() as Project;

    const [scriptsSnap, charsSnap, scenesSnap, timelineSnap] = await Promise.all([
      getDocs(query(collection(db, 'projects', projectId, 'scripts'), where('ownerId', '==', ownerId))),
      getDocs(query(collection(db, 'projects', projectId, 'characters'), where('ownerId', '==', ownerId))),
      getDocs(query(collection(db, 'projects', projectId, 'scenes'), where('ownerId', '==', ownerId))),
      getDoc(doc(db, 'projects', projectId, 'timeline', 'main')),
    ]);

    const script = scriptsSnap.empty ? null : (scriptsSnap.docs[0].data() as ScriptDoc);
    const characters = charsSnap.docs.map((d) => d.data() as CharacterDoc);
    const scenes = scenesSnap.docs
      .map((d) => d.data() as SceneDoc)
      .sort((a, b) => a.orderIndex - b.orderIndex);
    const timeline = timelineSnap.exists() ? (timelineSnap.data() as TimelineDoc) : null;

    return { project, script, characters, scenes, timeline };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

// Scripts, Characters, Scenes, Timeline
export async function saveProjectScript(
  projectId: string,
  ownerId: string,
  scriptData: Omit<ScriptDoc, 'id' | 'projectId' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<ScriptDoc> {
  const id = existingId || 'main';
  const path = `projects/${projectId}/scripts/${id}`;
  try {
    const ref = doc(db, 'projects', projectId, 'scripts', id);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        ...scriptData,
        updatedAt: serverTimestamp(),
      });
      return { ...(snap.data() as ScriptDoc), ...scriptData };
    }
    const payload: ScriptDoc = {
      id,
      projectId,
      ownerId,
      ...scriptData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveCharacter(
  projectId: string,
  ownerId: string,
  charData: Omit<CharacterDoc, 'id' | 'projectId' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<CharacterDoc> {
  const id = existingId || makeId('char');
  const path = `projects/${projectId}/characters/${id}`;
  try {
    const ref = doc(db, 'projects', projectId, 'characters', id);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        ...charData,
        updatedAt: serverTimestamp(),
      });
      return { ...(snap.data() as CharacterDoc), ...charData };
    }
    const payload: CharacterDoc = {
      id,
      projectId,
      ownerId,
      ...charData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCharacterDoc(projectId: string, characterId: string): Promise<void> {
  const path = `projects/${projectId}/characters/${characterId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId, 'characters', characterId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveScene(
  projectId: string,
  ownerId: string,
  sceneData: Omit<SceneDoc, 'id' | 'projectId' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<SceneDoc> {
  const id = existingId || makeId('scn');
  const path = `projects/${projectId}/scenes/${id}`;
  try {
    const ref = doc(db, 'projects', projectId, 'scenes', id);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        ...sceneData,
        updatedAt: serverTimestamp(),
      });
      return { ...(snap.data() as SceneDoc), ...sceneData };
    }
    const payload: SceneDoc = {
      id,
      projectId,
      ownerId,
      ...sceneData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteSceneDoc(projectId: string, sceneId: string): Promise<void> {
  const path = `projects/${projectId}/scenes/${sceneId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId, 'scenes', sceneId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveTimeline(
  projectId: string,
  ownerId: string,
  timelineData: Omit<TimelineDoc, 'projectId' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<TimelineDoc> {
  const path = `projects/${projectId}/timeline/main`;
  try {
    const ref = doc(db, 'projects', projectId, 'timeline', 'main');
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        ...timelineData,
        updatedAt: serverTimestamp(),
      });
      return { ...(snap.data() as TimelineDoc), ...timelineData };
    }
    const payload: TimelineDoc = {
      projectId,
      ownerId,
      ...timelineData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// Jobs & Credits (Reserve -> Deduct on completion / Release on failure)
export async function listUserJobs(uid: string): Promise<GenerationJob[]> {
  const path = 'generationJobs';
  try {
    const snap = await getDocs(query(collection(db, 'generationJobs'), where('ownerId', '==', uid)));
    return snap.docs
      .map((d) => d.data() as GenerationJob)
      .sort((a, b) => {
        const ta = (a.createdAt as { seconds?: number })?.seconds || 0;
        const tb = (b.createdAt as { seconds?: number })?.seconds || 0;
        return tb - ta;
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createGenerationJobRecord(
  uid: string,
  input: {
    id?: string;
    projectId?: string;
    sceneId?: string;
    type: GenerationJob['type'];
    provider: string;
    model: string;
    creditsReserved: number;
  }
): Promise<GenerationJob> {
  const id = input.id || makeId('job');
  const path = `generationJobs/${id}`;
  try {
    const payload: GenerationJob = {
      id,
      ownerId: uid,
      projectId: input.projectId || '',
      sceneId: input.sceneId || '',
      type: input.type,
      provider: input.provider,
      model: input.model,
      providerJobId: '',
      status: 'processing',
      creditsReserved: input.creditsReserved,
      creditsCharged: 0,
      outputUrl: '',
      errorMessage: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'generationJobs', id), payload);
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function completeJobAndDeductCredits(params: {
  uid: string;
  jobId: string;
  creditsToDeduct: number;
  currentBalance: number;
  description: string;
  outputUrl?: string;
}): Promise<number> {
  const newBalance = Math.max(0, params.currentBalance - params.creditsToDeduct);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'generationJobs', params.jobId), {
      status: 'completed',
      creditsReserved: 0,
      creditsCharged: params.creditsToDeduct,
      outputUrl: params.outputUrl || '',
      updatedAt: serverTimestamp(),
    });
    if (params.creditsToDeduct > 0) {
      batch.update(doc(db, 'users', params.uid), {
        creditsBalance: newBalance,
        updatedAt: serverTimestamp(),
      });
      const txId = makeId('tx');
      batch.set(doc(db, 'creditTransactions', txId), {
        id: txId,
        userId: params.uid,
        type: 'deduct',
        amount: -params.creditsToDeduct,
        balanceAfter: newBalance,
        description: params.description.slice(0, 300),
        jobId: params.jobId,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return newBalance;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `generationJobs/${params.jobId}`);
  }
}

export async function failJobAndReleaseCredits(params: {
  uid: string;
  jobId: string;
  currentBalance: number;
  errorMessage: string;
  cancelled?: boolean;
}): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'generationJobs', params.jobId), {
      status: params.cancelled ? 'cancelled' : 'failed',
      creditsReserved: 0,
      creditsCharged: 0,
      errorMessage: params.errorMessage.slice(0, 1000),
      updatedAt: serverTimestamp(),
    });
    const txId = makeId('tx');
    batch.set(doc(db, 'creditTransactions', txId), {
      id: txId,
      userId: params.uid,
      type: 'refund',
      amount: 0,
      balanceAfter: params.currentBalance,
      description: `Released reserved credits (${params.cancelled ? 'cancelled' : 'failed'})`,
      jobId: params.jobId,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `generationJobs/${params.jobId}`);
  }
}

// Media Assets
export async function recordMediaAsset(
  uid: string,
  asset: {
    projectId?: string;
    kind: MediaAsset['kind'];
    title: string;
    mimeType: string;
    url: string;
    sizeBytes: number;
    durationSec?: number;
  }
): Promise<MediaAsset> {
  const id = makeId('ast');
  const path = `mediaAssets/${id}`;
  try {
    const payload: MediaAsset = {
      id,
      ownerId: uid,
      projectId: asset.projectId || '',
      kind: asset.kind,
      title: asset.title.slice(0, 160),
      mimeType: asset.mimeType,
      url: asset.url,
      sizeBytes: asset.sizeBytes,
      durationSec: asset.durationSec || 0,
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'mediaAssets', id), payload);
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (userSnap.exists()) {
      const currentBytes = (userSnap.data() as UserProfile).storageUsedBytes || 0;
      await updateDoc(doc(db, 'users', uid), {
        storageUsedBytes: currentBytes + asset.sizeBytes,
        updatedAt: serverTimestamp(),
      });
    }
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listUserMediaAssets(uid: string): Promise<MediaAsset[]> {
  try {
    const snap = await getDocs(query(collection(db, 'mediaAssets'), where('ownerId', '==', uid)));
    return snap.docs
      .map((d) => d.data() as MediaAsset)
      .sort((a, b) => {
        const ta = (a.createdAt as { seconds?: number })?.seconds || 0;
        const tb = (b.createdAt as { seconds?: number })?.seconds || 0;
        return tb - ta;
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'mediaAssets');
  }
}

export async function listCreditTransactions(uid: string): Promise<CreditTransaction[]> {
  try {
    const snap = await getDocs(query(collection(db, 'creditTransactions'), where('userId', '==', uid)));
    return snap.docs
      .map((d) => d.data() as CreditTransaction)
      .sort((a, b) => {
        const ta = (a.createdAt as { seconds?: number })?.seconds || 0;
        const tb = (b.createdAt as { seconds?: number })?.seconds || 0;
        return tb - ta;
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'creditTransactions');
  }
}

// Notifications
export async function pushNotification(
  userId: string,
  input: {
    title: string;
    message: string;
    category: AppNotification['category'];
    projectId?: string;
  }
): Promise<void> {
  const id = makeId('ntf');
  try {
    await setDoc(doc(db, 'notifications', id), {
      id,
      userId,
      title: input.title.slice(0, 140),
      message: input.message.slice(0, 500),
      category: input.category,
      read: false,
      projectId: input.projectId || '',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `notifications/${id}`);
  }
}

export async function listNotifications(uid: string): Promise<AppNotification[]> {
  try {
    const snap = await getDocs(query(collection(db, 'notifications'), where('userId', '==', uid)));
    return snap.docs
      .map((d) => d.data() as AppNotification)
      .sort((a, b) => {
        const ta = (a.createdAt as { seconds?: number })?.seconds || 0;
        const tb = (b.createdAt as { seconds?: number })?.seconds || 0;
        return tb - ta;
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'notifications');
  }
}

export async function markNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

// Public Movies & Community
export async function listPublicMovies(): Promise<PublicMovie[]> {
  try {
    const snap = await getDocs(query(collection(db, 'publicMovies'), orderBy('publishedAt', 'desc')));
    return snap.docs.map((d) => d.data() as PublicMovie);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'publicMovies');
  }
}

export async function publishProjectToCommunity(
  project: Project,
  creatorName: string
): Promise<void> {
  const id = project.id;
  try {
    await updateDoc(doc(db, 'projects', project.id), {
      visibility: 'public',
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'publicMovies', id), {
      id,
      projectId: project.id,
      ownerId: project.ownerId,
      creatorName: creatorName.slice(0, 100),
      title: project.title.slice(0, 160),
      tagline: (project.tagline || '').slice(0, 240),
      synopsis: (project.synopsis || project.prompt || '').slice(0, 2000),
      genre: project.genre,
      visualStyle: project.visualStyle,
      aspectRatio: project.aspectRatio,
      posterUrl: project.posterUrl || '',
      videoUrl: project.finalVideoUrl || '',
      durationSec: project.estimatedDurationSec || 30,
      likesCount: project.likesCount || 0,
      commentsCount: 0,
      publishedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `publicMovies/${id}`);
  }
}

export async function unpublishProjectFromCommunity(projectId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      visibility: 'private',
      updatedAt: serverTimestamp(),
    });
    await deleteDoc(doc(db, 'publicMovies', projectId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `publicMovies/${projectId}`);
  }
}

export async function toggleMovieLike(movieId: string, userId: string): Promise<boolean> {
  const likeRef = doc(db, 'publicMovies', movieId, 'likes', userId);
  const movieRef = doc(db, 'publicMovies', movieId);
  try {
    const snap = await getDoc(likeRef);
    const batch = writeBatch(db);
    if (snap.exists()) {
      batch.delete(likeRef);
      batch.update(movieRef, { likesCount: increment(-1) });
      await batch.commit();
      return false;
    } else {
      batch.set(likeRef, { userId, movieId, createdAt: serverTimestamp() });
      batch.update(movieRef, { likesCount: increment(1) });
      await batch.commit();
      return true;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `publicMovies/${movieId}/likes/${userId}`);
  }
}

export async function listMovieComments(movieId: string): Promise<MovieComment[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'publicMovies', movieId, 'comments'), orderBy('createdAt', 'desc'))
    );
    return snap.docs.map((d) => d.data() as MovieComment);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `publicMovies/${movieId}/comments`);
  }
}

export async function addMovieComment(
  movieId: string,
  authorId: string,
  authorName: string,
  text: string
): Promise<MovieComment> {
  const id = makeId('cmt');
  try {
    const batch = writeBatch(db);
    const payload: MovieComment = {
      id,
      movieId,
      authorId,
      authorName: authorName.slice(0, 80),
      text: text.slice(0, 800),
      createdAt: serverTimestamp(),
    };
    batch.set(doc(db, 'publicMovies', movieId, 'comments', id), payload);
    batch.update(doc(db, 'publicMovies', movieId), { commentsCount: increment(1) });
    await batch.commit();
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `publicMovies/${movieId}/comments/${id}`);
  }
}

// Support & Moderation
export async function createSupportTicket(
  userId: string,
  input: { subject: string; category: string; message: string }
): Promise<SupportTicket> {
  const id = makeId('tkt');
  try {
    const payload: SupportTicket = {
      id,
      userId,
      subject: input.subject.slice(0, 160),
      category: input.category.slice(0, 60),
      message: input.message.slice(0, 2000),
      status: 'open',
      adminReply: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'supportTickets', id), payload);
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `supportTickets/${id}`);
  }
}

export async function listUserSupportTickets(userId: string): Promise<SupportTicket[]> {
  try {
    const snap = await getDocs(query(collection(db, 'supportTickets'), where('userId', '==', userId)));
    return snap.docs.map((d) => d.data() as SupportTicket);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'supportTickets');
  }
}

export async function createContentReport(
  reporterId: string,
  input: { movieId: string; reason: string; details: string }
): Promise<void> {
  const id = makeId('rpt');
  try {
    await setDoc(doc(db, 'contentReports', id), {
      id,
      reporterId,
      movieId: input.movieId,
      reason: input.reason.slice(0, 120),
      details: input.details.slice(0, 1000),
      status: 'pending',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `contentReports/${id}`);
  }
}

// Admin Operations
export async function adminFetchDashboardData(): Promise<{
  users: UserProfile[];
  projects: Project[];
  jobs: GenerationJob[];
  tickets: SupportTicket[];
  reports: ContentReport[];
}> {
  try {
    const [usersSnap, projSnap, jobsSnap, ticketsSnap, reportsSnap] = await Promise.all([
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'projects')),
      getDocs(collection(db, 'generationJobs')),
      getDocs(collection(db, 'supportTickets')),
      getDocs(collection(db, 'contentReports')),
    ]);
    return {
      users: usersSnap.docs.map((d) => d.data() as UserProfile),
      projects: projSnap.docs.map((d) => d.data() as Project),
      jobs: jobsSnap.docs.map((d) => d.data() as GenerationJob),
      tickets: ticketsSnap.docs.map((d) => d.data() as SupportTicket),
      reports: reportsSnap.docs.map((d) => d.data() as ContentReport),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'adminDashboard');
  }
}

export async function adminAdjustUserCredits(params: {
  actorId: string;
  targetUser: UserProfile;
  delta: number;
  planId?: PlanId;
  reason: string;
}): Promise<void> {
  const newBal = Math.max(0, params.targetUser.creditsBalance + params.delta);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', params.targetUser.uid), {
      creditsBalance: newBal,
      planId: params.planId || params.targetUser.planId,
      updatedAt: serverTimestamp(),
    });
    const txId = makeId('tx');
    batch.set(doc(db, 'creditTransactions', txId), {
      id: txId,
      userId: params.targetUser.uid,
      type: 'grant',
      amount: params.delta,
      balanceAfter: newBal,
      description: `Admin adjustment: ${params.reason}`.slice(0, 300),
      createdAt: serverTimestamp(),
    });
    const logId = makeId('aud');
    batch.set(doc(db, 'adminAuditLogs', logId), {
      id: logId,
      actorId: params.actorId,
      action: 'ADJUST_USER_CREDITS',
      targetId: params.targetUser.uid,
      details: `${params.delta} credits (${params.reason}) -> ${newBal}`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${params.targetUser.uid}`);
  }
}

export async function adminReplySupportTicket(params: {
  actorId: string;
  ticketId: string;
  status: SupportTicket['status'];
  adminReply: string;
}): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'supportTickets', params.ticketId), {
      status: params.status,
      adminReply: params.adminReply.slice(0, 2000),
      updatedAt: serverTimestamp(),
    });
    const logId = makeId('aud');
    batch.set(doc(db, 'adminAuditLogs', logId), {
      id: logId,
      actorId: params.actorId,
      action: 'UPDATE_SUPPORT_TICKET',
      targetId: params.ticketId,
      details: `Status=${params.status}`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `supportTickets/${params.ticketId}`);
  }
}

export async function adminUpdateReportStatus(params: {
  actorId: string;
  report: ContentReport;
  status: ContentReport['status'];
  removePublicMovie: boolean;
}): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'contentReports', params.report.id), {
      status: params.status,
    });
    if (params.removePublicMovie) {
      batch.delete(doc(db, 'publicMovies', params.report.movieId));
    }
    const logId = makeId('aud');
    batch.set(doc(db, 'adminAuditLogs', logId), {
      id: logId,
      actorId: params.actorId,
      action: 'MODERATE_REPORT',
      targetId: params.report.id,
      details: `status=${params.status}, removed=${params.removePublicMovie}`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `contentReports/${params.report.id}`);
  }
}
