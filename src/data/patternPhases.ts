import type { Pattern } from '../types';

/**
 * Four written steps for each motion pattern.
 * The animation timing follows the same order:
 * - Stretch-start patterns: 1 start position, 2 lift to the top, 3 top squeeze, 4 lower to the start.
 * - Top-start patterns:      1 start position at the top, 2 lower under control, 3 lift to the top, 4 finish at the top.
 * Custom motions use their own key times (see EXERCISE_MOTIONS) and match these steps as closely as possible.
 */
export const PATTERN_PHASES: Record<Pattern, string[]> = {
  // ---------------- chest ----------------
  press_flat: [
    'Lie on the bench with feet planted and hold the bar or handles over the mid-chest.',
    'Lower the weight to the mid-chest with elbows about 45 degrees.',
    'Press the weight up and slightly back over the shoulders.',
    'Finish over the shoulders with the wrists over the elbows and reset.',
  ],
  press_incline: [
    'Set the bench to 30–40 degrees, sit back with feet planted and hold the weight over the upper chest.',
    'Lower the weight to the upper chest with elbows under the hands.',
    'Press up and slightly back over the collarbone.',
    'Finish over the collarbone with the wrists over the elbows and reset.',
  ],
  press_decline: [
    'Lie on the decline bench, secure your legs and hold the weight over the chest.',
    'Lower the weight to the lower chest.',
    'Press the weight up over the chest.',
    'Finish over the chest and reset for the next rep.',
  ],
  press_oh: [
    'Stand or sit tall with the ribs down and hold the weight at shoulder height.',
    'Press the weight overhead until the arms are long.',
    'Finish with the wrists over the elbows and the ribs down.',
    'Lower the weight to the shoulders with control.',
  ],
  press_machine: [
    'Adjust the seat so the handles line up with the shoulders and grip them.',
    'Press the handles up until the arms are almost straight.',
    'Squeeze the shoulders at the top without locking the elbows.',
    'Lower slowly until the elbows are bent at about shoulder height.',
  ],
  fly: [
    'Lie on the bench with a light weight in each hand and the arms open with a soft elbow bend.',
    'Bring the weights back together over the chest.',
    'Squeeze the chest at the top.',
    'Lower slowly to the stretch position.',
  ],
  cable_fly: [
    'Set the pulleys and step between the towers with one foot forward and the arms open with a soft bend.',
    'Bring the hands together in front of the chest and squeeze.',
    'Hold the squeeze for a moment.',
    'Return slowly to the stretch position.',
  ],
  pushup: [
    'Start in a high plank with hands under the shoulders and a straight line from head to heels.',
    'Lower the chest toward the floor with elbows about 45 degrees.',
    'Push the floor away and return to the top.',
    'Finish in a straight line from head to heels and repeat.',
  ],
  dip: [
    'Support the body on the bars and lean slightly forward with straight arms.',
    'Lower until the upper arms are about parallel to the floor.',
    'Press up until the elbows are straight but not locked.',
    'Finish tall on straight arms and repeat.',
  ],
  pullover: [
    'Lie across a bench with a light weight held behind the head and slightly bent elbows.',
    'Pull the weight back over the chest using the upper back.',
    'Squeeze the lats with the weight over the chest.',
    'Lower slowly back behind the head to a stretch.',
  ],
  // ---------------- arms ----------------
  curl: [
    'Stand or sit tall with the arms by the sides, elbows near the ribs and the weight in the hands.',
    'Curl the weight toward the shoulder without moving the upper arm.',
    'Squeeze at the top with the palm turning up, if the grip allows.',
    'Lower slowly to full elbow extension.',
  ],
  hammer_curl: [
    'Stand tall with a neutral grip, palms facing each other and arms by the sides.',
    'Curl the weight while keeping the palms facing each other.',
    'Squeeze at the top without swinging the body.',
    'Lower slowly to the start.',
  ],
  preacher_curl: [
    'Sit or stand at the preacher pad with the upper arms resting on it and the arms nearly straight.',
    'Curl the weight up without lifting the elbow off the pad.',
    'Squeeze at the top.',
    'Lower slowly until the arm is nearly straight.',
  ],
  pushdown: [
    'Stand tall with the elbows tucked at the sides and the hands at the chest holding the bar or rope.',
    'Extend the elbows until the arms are straight.',
    'Squeeze the triceps at the bottom.',
    'Let the elbows bend slowly to the start.',
  ],
  overhead_triceps: [
    'Stand or sit tall with the weight held overhead and the elbows almost straight.',
    'Bend the elbows to lower the weight behind the head, keeping the upper arms still.',
    'Straighten the elbows to lift the weight overhead.',
    'Finish tall with the elbows almost straight and the ribs down.',
  ],
  skullcrusher: [
    'Lie on the bench with the weight held over the chest and the arms almost straight.',
    'Bend the elbows to lower the weight toward the forehead, keeping the upper arms still.',
    'Straighten the elbows to press back up.',
    'Finish over the chest with the arms almost straight and reset.',
  ],
  kickback_triceps: [
    'Hinge forward with the upper arm along the side and the elbow bent.',
    'Straighten the elbow to push the weight back.',
    'Squeeze the triceps at the end of the movement.',
    'Bend the elbow slowly to the start.',
  ],
  wrist_curl: [
    'Rest the forearms on the thighs or a bench with the palms up and the weight in the hands.',
    'Curl the wrists up against the weight.',
    'Squeeze at the top of the curl.',
    'Lower slowly until you feel a stretch in the forearm.',
  ],
  reverse_wrist_curl: [
    'Rest the forearms on the thighs with the palms down and the weight in the hands.',
    'Lift the back of the hands up against the weight.',
    'Squeeze at the top of the lift.',
    'Lower slowly until you feel a stretch.',
  ],
  // ---------------- back ----------------
  pullup: [
    'Hang from the bar with hands just wider than the shoulders.',
    'Set the shoulder blades down and back, then pull the chest toward the bar.',
    'Pull until the chin clears the bar and squeeze.',
    'Lower slowly to a full hang.',
  ],
  pulldown: [
    'Sit with the thighs secured and grip the bar wider than the shoulders, arms long.',
    'Lean back slightly, lift the chest and pull the bar to the upper chest with the elbows driving down.',
    'Squeeze the shoulder blades at the bottom.',
    'Let the bar rise slowly to a full stretch.',
  ],
  straight_arm_pulldown: [
    'Stand facing the cable and hold the bar with straight arms at head height.',
    'Keep the elbows almost straight and pull the bar down in an arc toward the thighs.',
    'Squeeze the lats with the bar at the thighs.',
    'Return slowly until the hands are at head height.',
  ],
  row_barbell: [
    'Hinge forward with a flat back and let the arms hang with the bar just outside the knees.',
    'Set the shoulders back and pull the bar to the lower ribs.',
    'Squeeze the shoulder blades at the top.',
    'Lower slowly to straight arms, keeping the back flat.',
  ],
  row_db: [
    'Set up with a flat back and let the weight hang under the shoulder.',
    'Pull the weight to the hip with the elbow close to the body.',
    'Squeeze at the top without twisting the torso.',
    'Lower slowly to a full stretch.',
  ],
  row_cable: [
    'Sit or stand tall with the feet braced, the arms extended and the handle in the hands.',
    'Pull the handle to the lower ribs with the elbows close to the body.',
    'Squeeze the shoulder blades without leaning back.',
    'Let the handle travel forward slowly to straight arms.',
  ],
  face_pull: [
    'Set the rope at upper-chest or face height, hold it with the thumbs back and step back until the cable is taut with straight arms.',
    'Pull the rope toward the face while turning the hands out.',
    'Squeeze the rear shoulders at the end of the pull.',
    'Return slowly with straight arms.',
  ],
  reverse_fly: [
    'Set up with a light weight in each hand and a soft elbow bend, arms in front of the chest.',
    'Open the arms wide and squeeze the rear shoulders.',
    'Hold the squeeze at shoulder height.',
    'Lower slowly to the start.',
  ],
  shrug: [
    'Stand tall holding the weight with relaxed arms and the shoulders down.',
    'Lift the shoulders straight up toward the ears.',
    'Pause at the top and squeeze.',
    'Lower the shoulders slowly.',
  ],
  deadlift: [
    'Stand tall with feet hip-width apart and the bar over the mid-foot.',
    'Hinge and bend the knees, keeping a flat back, and lower the bar along the legs.',
    'Push the floor away and stand tall with the bar close to the legs.',
    'Finish tall with the ribs down and the bar at the thighs.',
  ],
  rdl: [
    'Stand tall holding the weight in front of the thighs with slightly bent knees.',
    'Push the hips back and slide the weight down the thighs with a flat back.',
    'Drive the hips forward to stand tall.',
    'Finish tall with the weight at the thighs and reset.',
  ],
  back_extension: [
    'Set the pad below the hip bones with the body straight.',
    'Hinge down until you feel a stretch in the back of the thighs.',
    'Lift the chest and hips until the body is in a straight line.',
    'Finish in a straight line and reset for the next rep.',
  ],
  // ---------------- shoulders ----------------
  lateral_raise: [
    'Stand tall with light weights by the sides and a soft elbow bend.',
    'Lead with the elbows and lift the weights out to the sides.',
    'Stop at about shoulder height.',
    'Lower slowly to the start.',
  ],
  front_raise: [
    'Stand tall with the weights in front of the thighs and a soft elbow bend.',
    'Lift the weight forward to shoulder height.',
    'Pause briefly at the top.',
    'Lower slowly to the start.',
  ],
  external_rotation: [
    'Stand side-on to the cable or band with the elbow bent at 90 degrees and the elbow at the side.',
    'Rotate the forearm outward against the resistance.',
    'Squeeze the back of the shoulder at the end position.',
    'Return slowly to the start.',
  ],
  wall_slide: [
    'Stand with the back against a wall, the forearms touching it and elbows bent.',
    'Slide the arms up the wall as far as you can without arching.',
    'Keep the ribs down and the shoulders back at the top.',
    'Lower slowly to the start.',
  ],
  // ---------------- legs ----------------
  squat_barbell: [
    'Set the bar on the upper back and stand with feet shoulder-width apart.',
    'Sit down between the knees with the chest up.',
    'Drive through the whole foot to stand tall.',
    'Finish tall with the ribs down and reset.',
  ],
  squat_goblet: [
    'Hold one weight at the chest and stand with feet shoulder-width apart.',
    'Sit down between the feet while keeping the chest tall.',
    'Push the floor away to stand tall.',
    'Finish tall with the weight at the chest and reset.',
  ],
  leg_press: [
    'Sit with the back and hips flat on the pad and the legs extended on the platform.',
    'Bend the knees to lower the platform until they are bent comfortably.',
    'Push through the whole foot to press the platform away without lifting the hips.',
    'Finish just short of locking the knees and reset.',
  ],
  leg_extension: [
    'Sit with the knees lined up with the machine axle and the legs bent.',
    'Extend the knees until the legs are long.',
    'Squeeze the thighs at the top.',
    'Lower slowly to the start.',
  ],
  leg_curl_seated: [
    'Sit with the pad on the back of the lower calves and the legs extended.',
    'Curl the heels down and back toward the seat.',
    'Squeeze the hamstrings.',
    'Return slowly to the start.',
  ],
  leg_curl_lying: [
    'Lie face down with the pad on the back of the ankles and the legs straight.',
    'Curl the heels toward the glutes.',
    'Squeeze the hamstrings without lifting the hips.',
    'Lower slowly to the start.',
  ],
  standing_leg_curl: [
    'Stand tall in the machine with the pad on the back of the ankle and the leg straight.',
    'Curl the heel toward the glute.',
    'Squeeze the hamstring.',
    'Lower slowly to the start.',
  ],
  lunge: [
    'Stand tall with or without weights at the sides.',
    'Step forward or back and lower until both knees are about 90 degrees.',
    'Push through the front foot to return to standing.',
    'Finish tall with the front knee over the ankle and reset.',
  ],
  bulgarian: [
    'Place the back foot on a bench and set the front foot forward, standing tall.',
    'Lower straight down until the front thigh is about parallel to the floor.',
    'Push through the front foot to rise back up.',
    'Finish tall with most of the weight on the front foot.',
  ],
  step_up: [
    'Stand facing a box with one whole foot on top and the other foot on the floor.',
    'Step up and stand tall on the box.',
    'Pause tall on the box with the hips and knee straight.',
    'Lower the other foot slowly to the floor with control.',
  ],
  hip_thrust: [
    'Sit with the upper back on a bench, feet planted and the weight over the hips.',
    'Tuck the chin and drive the hips up until the body is in a straight line.',
    'Squeeze the glutes at the top.',
    'Lower the hips slowly with control.',
  ],
  glute_bridge: [
    'Lie on the back with knees bent and feet flat.',
    'Tuck the pelvis and press through the heels to lift the hips.',
    'Lift until the body is in a straight line and squeeze the glutes.',
    'Lower slowly with control.',
  ],
  kickback: [
    'Attach the strap to the ankle and face the cable, holding on for balance.',
    'Kick the leg back and slightly up without arching the back.',
    'Squeeze the glute at the top.',
    'Return slowly to the start.',
  ],
  abduction: [
    'Sit or stand on the machine or band with light tension and the legs together.',
    'Press the knees or legs outward.',
    'Squeeze the outer hips.',
    'Return slowly to the start.',
  ],
  adduction: [
    'Sit on the machine with the pads on the inner thighs and the legs apart.',
    'Bring the legs together against the pad.',
    'Squeeze the inner thighs.',
    'Return slowly to the start.',
  ],
  nordic: [
    'Kneel with the ankles fixed and the body in a straight line.',
    'Lower the chest forward as slowly as possible.',
    'Push back up to the kneeling position, or use the hands or a band to help.',
    'Finish tall on the knees with the hips straight.',
  ],
  glute_ham_raise: [
    'Kneel with the feet fixed and the hips straight.',
    'Lower the chest forward under control.',
    'Lift the chest until the hips and knees are in a straight line.',
    'Finish with the body in a straight line from the knees and reset.',
  ],
  // ---------------- lower legs ----------------
  calf_raise_standing: [
    'Stand with the balls of the feet on the step and the heels lowered.',
    'Rise onto the toes as high as possible.',
    'Pause at the top.',
    'Lower the heels slowly to a stretch.',
  ],
  calf_raise_seated: [
    'Sit with the pad on the knees, the balls of the feet on the plate and the heels lowered.',
    'Push the heels up through the toes.',
    'Pause at the top.',
    'Lower slowly to a stretch.',
  ],
  tibialis_raise: [
    'Stand with the back against a wall, heels slightly forward and toes down.',
    'Lift the toes up toward the shins.',
    'Pause at the top.',
    'Lower slowly.',
  ],
  // ---------------- core ----------------
  crunch: [
    'Lie on the back with knees bent and hands at the chest or temples.',
    'Curl the ribs toward the hips.',
    'Squeeze the abs at the top.',
    'Lower slowly without pulling the head.',
  ],
  reverse_crunch: [
    'Lie on the back with the hips and knees bent and hands by the sides.',
    'Curl the hips toward the ribs.',
    'Lift the tailbone slightly off the floor and squeeze.',
    'Lower slowly.',
  ],
  leg_raise_hanging: [
    'Hang from the bar with the shoulders active and the legs down.',
    'Raise the knees or straight legs to hip height or higher.',
    'Squeeze the abs at the top and control the swing.',
    'Lower slowly to the start.',
  ],
  leg_raise_lying: [
    'Lie on the back with legs straight and hands by the hips.',
    'Lift the legs to about vertical while pressing the lower back down.',
    'Pause at the top.',
    'Lower slowly without arching the back.',
  ],
  plank: [
    'Set the hands under the shoulders and the toes on the floor.',
    'Make a straight line from head to heels.',
    'Brace the abs and squeeze the glutes.',
    'Breathe slowly while holding.',
  ],
  side_plank: [
    'Lie on one side with the elbow under the shoulder.',
    'Lift the hips to make a straight line from head to feet.',
    'Hold the position with the abs braced.',
    'Lower slowly and switch sides.',
  ],
  dead_bug: [
    'Lie on the back with arms up and knees bent at 90 degrees.',
    'Lower the opposite arm and leg toward the floor.',
    'Return to the start with the lower back pressed down.',
    'Switch sides and repeat with control.',
  ],
  ab_wheel: [
    'Kneel with the wheel under the shoulders and the hips and back in a straight line.',
    'Roll the wheel forward while keeping the hips and back in a straight line.',
    'Pull the wheel back with the abs to the kneeling position.',
    'Finish kneeling tall with the abs braced and reset.',
  ],
  pallof: [
    'Stand side-on to the cable with the handle at the chest.',
    'Press the handle straight forward and resist any twist.',
    'Hold the arms straight and keep the ribs down.',
    'Return slowly to the chest and repeat.',
  ],
  woodchop: [
    'Stand side-on to the cable and hold the handle at the high shoulder.',
    'Pull the handle down and across the body while turning the feet slightly.',
    'Return slowly to the high shoulder.',
    'Finish tall with the handle at the high shoulder and reset.',
  ],
  mountain_climber: [
    'Start in a high plank with the hands under the shoulders.',
    'Drive one knee toward the chest.',
    'Switch legs quickly while keeping the hips low.',
    'Keep the core braced through the set.',
  ],
  // ---------------- full body / cardio ----------------
  carry: [
    'Stand tall holding a heavy weight at the side or in one hand.',
    'Brace the core and keep the shoulders down.',
    'Walk with short, steady steps.',
    'Set the weight down with a flat back.',
  ],
  kettlebell_swing: [
    'Stand tall with the kettlebell at chest height and the hips braced.',
    'Let the bell fall as you hinge at the hips and hike it back between the legs.',
    'Snap the hips forward to swing the bell up to chest height.',
    'Finish tall with the bell at chest height and reset.',
  ],
  burpee: [
    'Stand tall, then squat down and place the hands on the floor.',
    'Step or jump the feet back to a plank.',
    'Push up, bring the feet in and stand or jump up.',
    'Finish tall and repeat at a steady pace you can control.',
  ],
  sled_push: [
    'Grip the sled handles and lean forward with a flat back.',
    'Drive through the legs to push the sled forward.',
    'Take short, powerful steps.',
    'Finish the push, walk back and repeat.',
  ],
  sled_pull: [
    'Attach the strap and face away from the sled with the arms extended.',
    'Walk forward, pulling the sled hand over hand with the arms and legs.',
    'Keep the core braced through the pull.',
    'Let the arms extend slowly and repeat.',
  ],
  hang: [
    'Grip the bar with straight arms and relax the shoulders slightly.',
    'Hold the position and breathe slowly.',
    'Keep the grip strong but not painful.',
    'Step down with control.',
  ],
  cardio: [
    'Start at an easy pace to warm up.',
    'Move at the planned steady or interval pace.',
    'Keep your breathing and posture controlled.',
    'Slow down gradually to finish.',
  ],
  mobility: [
    'Set a comfortable starting position.',
    'Move slowly into the stretch or range.',
    'Hold or pause without forcing.',
    'Return slowly to the start.',
  ],
  jump: [
    'Stand tall with the feet under the hips.',
    'Dip and load the hips and knees.',
    'Jump up or forward with the arms.',
    'Land softly with bent knees and reset.',
  ],
  agility: [
    'Start with soft knees and light feet.',
    'Move quickly through the steps.',
    'Keep the chest up and arms active.',
    'Reset and repeat at controlled speed.',
  ],
  shadowbox: [
    'Take a balanced boxing stance with hands up.',
    'Throw a light controlled punch and rotate the hips.',
    'Return the hand to guard quickly.',
    'Move the feet and repeat the combination.',
  ],
  bag: [
    'Stand in a balanced stance at a safe distance from the bag.',
    'Throw a controlled punch and rotate the hips.',
    'Return the hand to guard quickly.',
    'Reset the stance and repeat.',
  ],
  medicine_ball: [
    'Hold the soft ball overhead with both hands.',
    'Swing the arms and hips to raise the ball.',
    'Slam the ball down into the floor.',
    'Pick the ball up with a flat back and reset.',
  ],
};

/**
 * Exercise-specific steps where the exercise uses a shared animation pattern but has a
 * different setup, grip, machine or body position from the pattern's default wording.
 */
export const EXERCISE_PHASE_OVERRIDES: Record<string, string[]> = {
  // Chest
  close_grip_bench: [
    'Lie on the bench with feet planted and hold the bar over the mid-chest with hands about shoulder-width apart.',
    'Lower the bar to the mid-chest with the elbows close to the ribs.',
    'Press the bar up over the mid-chest.',
    'Finish over the chest with the wrists over the elbows and reset.',
  ],
  incline_pushup: [
    'Place the hands on a bench with the body in a straight line from head to heels and the feet on the floor.',
    'Lower the chest toward the bench with elbows about 45 degrees.',
    'Push the bench away and return to the top.',
    'Finish in a straight line and repeat.',
  ],
  decline_pushup: [
    'Place the feet on a bench and the hands on the floor with the body in a straight line.',
    'Lower the chest toward the floor with elbows about 45 degrees.',
    'Push the floor away and return to the top.',
    'Finish in a straight line and repeat.',
  ],
  diamond_pushup: [
    'Start in a high plank with the hands close together under the chest, thumbs and index fingers forming a diamond.',
    'Lower the chest toward the hands with the elbows close to the body.',
    'Push the floor away and return to the top.',
    'Finish in a straight line and repeat.',
  ],
  triceps_dip: [
    'Support the body on the bars with an upright torso and straight arms.',
    'Lower until the upper arms are about parallel to the floor, elbows close to the body.',
    'Press up until the elbows are straight but not locked.',
    'Finish tall on straight arms and repeat.',
  ],
  pec_deck: [
    'Sit on the machine with the back flat and the pads or handles at chest height.',
    'Bring the hands together in front of the chest and squeeze.',
    'Hold the squeeze for a moment.',
    'Return slowly to the stretch position.',
  ],
  low_to_high_fly: [
    'Stand between low pulleys with the arms down and open at the sides.',
    'Swing the hands up and together in front of the upper chest.',
    'Squeeze the upper chest at the top.',
    'Lower slowly to the stretch position.',
  ],
  high_to_low_fly: [
    'Stand between high pulleys with the hands high and open at the sides.',
    'Pull the hands down and together in front of the hips.',
    'Squeeze the lower chest at the bottom.',
    'Return slowly to the high stretch position.',
  ],
  // Back
  assisted_pullup: [
    'Set the assistance and grip the handles or bar with the arms long.',
    'Set the shoulder blades down and back, then pull until the chin clears the bar.',
    'Squeeze at the top.',
    'Lower slowly to a full stretch.',
  ],
  chest_supported_row: [
    'Lie chest-down on the incline bench with the weights hanging under the shoulders.',
    'Pull the weights toward the hips with the elbows close to the body.',
    'Squeeze the shoulder blades at the top.',
    'Lower slowly to a full stretch.',
  ],
  machine_row: [
    'Sit on the machine with the chest against the pad and the handles in front.',
    'Pull the handles toward the lower ribs with the elbows close to the body.',
    'Squeeze the shoulder blades at the top.',
    'Return slowly to straight arms.',
  ],
  rear_delt_fly: [
    'Hinge forward with a flat back and hold a light weight in each hand, arms hanging.',
    'Open the arms wide and squeeze the rear shoulders.',
    'Hold the squeeze at shoulder height.',
    'Lower slowly to the start.',
  ],
  reverse_pec_deck: [
    'Sit on the machine facing the pad with the handles in front at shoulder height.',
    'Open the arms wide and squeeze the rear shoulders.',
    'Hold the squeeze for a moment.',
    'Return slowly to the start.',
  ],
  cable_rear_delt_fly: [
    'Stand tall facing the cable with the rope or handles at shoulder height and the arms extended.',
    'Open the arms wide and squeeze the rear shoulders.',
    'Hold the squeeze for a moment.',
    'Return slowly to the start.',
  ],
  // Shoulders
  machine_shoulder_press: [
    'Adjust the seat so the handles line up with the shoulders and grip them.',
    'Press the handles up until the arms are almost straight.',
    'Squeeze the shoulders at the top without locking the elbows.',
    'Lower slowly until the elbows are bent at about shoulder height.',
  ],
  cable_lateral_raise: [
    'Stand side-on to the cable with the handle in the working hand and the arm down.',
    'Lift the arm out to the side, leading with the elbow.',
    'Stop at about shoulder height.',
    'Lower slowly to the start and repeat with the other arm.',
  ],
  machine_lateral_raise: [
    'Sit on the machine with the pads on the outer upper arms and the arms down.',
    'Lift the elbows out to the sides against the pads.',
    'Stop at about shoulder height.',
    'Lower slowly to the start.',
  ],
  // Arms
  cross_body_hammer: [
    'Stand tall with a neutral grip and one arm down at the side.',
    'Curl the weight across the body toward the opposite shoulder.',
    'Squeeze at the top without swinging the body.',
    'Lower slowly to the start and repeat with the other arm.',
  ],
  incline_db_curl: [
    'Sit back on the incline bench with the arms hanging straight and palms forward.',
    'Curl the weights toward the shoulders without lifting the upper arms.',
    'Squeeze at the top.',
    'Lower slowly to full elbow extension.',
  ],
  concentration_curl: [
    'Sit on the bench with the legs spread and the working elbow resting on the inner thigh, arm straight.',
    'Curl the weight toward the shoulder.',
    'Squeeze the biceps at the top.',
    'Lower slowly to full elbow extension and repeat with the other arm.',
  ],
  spider_curl: [
    'Lie chest-down on the incline bench with the arms hanging straight down.',
    'Curl the weights toward the shoulders.',
    'Squeeze at the top.',
    'Lower slowly to full elbow extension.',
  ],
  bayesian_curl: [
    'Stand facing away from the cable with the working arm behind the body and the elbow straight.',
    'Curl the handle forward and up toward the shoulder.',
    'Squeeze the biceps at the top.',
    'Lower slowly to a full stretch and repeat with the other arm.',
  ],
  high_cable_curl: [
    'Stand facing the high pulley with the upper arms raised in front and the elbows straight.',
    'Curl the handle toward the forehead against the cable.',
    'Squeeze the biceps at the top.',
    'Lower slowly to straight arms and repeat with the other arm.',
  ],
  reverse_curl: [
    'Stand tall with a pronated grip on the bar and the arms by the sides.',
    'Curl the bar toward the shoulders without moving the upper arms.',
    'Squeeze at the top.',
    'Lower slowly to full elbow extension.',
  ],
  single_arm_pushdown: [
    'Stand tall with the working elbow tucked at the side and the hand at the chest holding the handle.',
    'Extend the elbow until the arm is straight.',
    'Squeeze the triceps at the bottom.',
    'Let the elbow bend slowly to the start and repeat with the other arm.',
  ],
  pronation: [
    'Sit or stand with the forearm supported and the elbow bent at 90 degrees, holding a light weight with the palm up.',
    'Turn the palm down toward the floor against the weight.',
    'Hold the end position for a moment.',
    'Return slowly to the palm-up position.',
  ],
  supination: [
    'Sit or stand with the forearm supported and the elbow bent at 90 degrees, holding a light weight with the palm down.',
    'Turn the palm up toward the ceiling against the weight.',
    'Hold the end position for a moment.',
    'Return slowly to the palm-down position.',
  ],
  wrist_roller: [
    'Stand tall holding the roller bar in front of the body with the arms almost straight.',
    'Roll the weight up by extending the wrists.',
    'Pause when the weight reaches the top.',
    'Roll it down slowly with control.',
  ],
  finger_extension: [
    'Sit or stand with the forearm supported and the band looped around the fingers.',
    'Open the fingers against the band.',
    'Spread the fingers fully and hold.',
    'Return slowly to the start.',
  ],
  machine_triceps_ext: [
    'Adjust the seat so the elbows line up with the machine pivot and grip the handles overhead.',
    'Bend the elbows to lower the handles behind the head, keeping the upper arms still.',
    'Straighten the elbows to press the handles back up.',
    'Finish with the arms almost straight and reset.',
  ],
  // Core
  cable_crunch: [
    'Kneel facing the cable with the rope held beside the head and the hips fixed.',
    'Curl the ribs toward the hips against the cable.',
    'Squeeze the abs at the bottom.',
    'Return slowly to the start without moving the hips.',
  ],
  machine_crunch: [
    'Sit on the machine with the chest against the pad and the handles at the chest.',
    'Curl the ribs toward the hips against the pad.',
    'Squeeze the abs at the bottom.',
    'Return slowly to the start.',
  ],
  bird_dog: [
    'Kneel on all fours with hands under shoulders and knees under hips.',
    'Reach one arm forward and the opposite leg back.',
    'Return and switch sides with control.',
    'Finish square on all fours and repeat.',
  ],
  // Legs
  front_squat: [
    'Rack the bar on the front of the shoulders and stand with feet shoulder-width apart.',
    'Sit down between the knees with the chest tall and elbows up.',
    'Drive through the whole foot to stand tall.',
    'Finish tall with the bar on the shoulders and reset.',
  ],
  hack_squat: [
    'Lean back against the pad with the feet shoulder-width on the platform and the legs extended.',
    'Bend the knees to lower until they are bent comfortably.',
    'Push through the whole foot to stand without locking the knees.',
    'Finish tall against the pad and reset.',
  ],
  bodyweight_squat: [
    'Stand with feet shoulder-width apart and the arms forward for balance.',
    'Sit down between the feet while keeping the chest tall.',
    'Push the floor away to stand tall.',
    'Finish tall and reset.',
  ],
  split_squat: [
    'Stand with one foot forward and the other back and the weight over the front foot.',
    'Lower straight down until the front thigh is about parallel to the floor.',
    'Push through the front foot to rise back up.',
    'Finish tall and repeat on the other side.',
  ],
  single_leg_rdl: [
    'Stand tall on one leg holding the weight in front of the thigh with the knee slightly bent.',
    'Push the hips back and slide the weight down the thigh while the other leg extends back.',
    'Drive the hips forward to stand tall.',
    'Finish tall and repeat with the other leg.',
  ],
  good_morning: [
    'Set the bar on the upper back and stand tall with soft knees.',
    'Push the hips back and lower the chest toward the floor with a flat back.',
    'Drive the hips forward to stand tall.',
    'Finish tall with the bar on the back and the ribs down.',
  ],
  single_leg_glute_bridge: [
    'Lie on the back with one knee bent and the other leg extended.',
    'Tuck the pelvis and press through the heel to lift the hips.',
    'Lift until the body is in a straight line and squeeze the glutes.',
    'Lower slowly and repeat on the other side.',
  ],
  cable_kickback: [
    'Attach the strap to the ankle and face the cable, holding on for balance, the working leg back.',
    'Kick the leg back and slightly up without arching the back.',
    'Squeeze the glute at the top.',
    'Return slowly to the start and repeat with the other leg.',
  ],
  cable_hip_abduction: [
    'Stand side-on to the cable with the ankle cuff on the working ankle and the cable taut.',
    'Move the working leg out and away from the cable.',
    'Squeeze the outer hip at the end position.',
    'Return slowly to the start and repeat with the other leg.',
  ],
  cable_hip_adduction: [
    'Stand side-on to the cable with the ankle cuff on the working ankle and the working leg away from the cable.',
    'Pull the working leg across toward the cable.',
    'Squeeze the inner thigh at the end position.',
    'Return slowly to the start and repeat with the other leg.',
  ],
  banded_lateral_walk: [
    'Place a loop band just above the knees and sit into a quarter squat.',
    'Push the knees out against the band to take a short sideways step.',
    'Bring the other foot in without letting the knees cave.',
    'Keep tension on the band and repeat for the planned steps.',
  ],
  clamshell: [
    'Lie on the side with a loop band above the knees, hips stacked and knees bent.',
    'Open the top knee against the band while keeping the feet together.',
    'Squeeze the outer hip at the top.',
    'Lower slowly to the start and repeat on the other side.',
  ],
  // Lower legs
  single_leg_calf_raise: [
    'Stand on one foot with the ball of the foot on a step and the heel lowered.',
    'Rise onto the toes as high as possible.',
    'Pause at the top.',
    'Lower the heel slowly to a stretch and repeat with the other foot.',
  ],
  leg_press_calf_raise: [
    'Sit in the leg press with the balls of the feet on the platform and the knees bent slightly.',
    'Push the platform through the toes as far as comfortable.',
    'Pause at the top.',
    'Lower slowly to a stretch.',
  ],
  // Full body
  suitcase_carry: [
    'Stand tall holding one heavy weight at the side with the shoulders level.',
    'Brace the core and keep the ribs stacked over the hips.',
    'Walk with short, steady steps without leaning to the side.',
    'Finish tall and set the weight down with a flat back.',
  ],
};

export function phasesForExercise(id: string, pattern: Pattern): string[] {
  return EXERCISE_PHASE_OVERRIDES[id] ?? PATTERN_PHASES[pattern];
}

export const PATTERN_CAMERA: Partial<Record<Pattern, 'front' | 'side' | 'rear'>> = {
  press_flat: 'side', press_incline: 'side', press_decline: 'side', row_barbell: 'side', rdl: 'side',
  deadlift: 'side', squat_barbell: 'side', squat_goblet: 'side', lunge: 'side', bulgarian: 'side',
  hip_thrust: 'side', glute_bridge: 'side', back_extension: 'side', crunch: 'side', reverse_crunch: 'side',
  leg_raise_lying: 'side', plank: 'side', ab_wheel: 'side', calf_raise_standing: 'side', calf_raise_seated: 'side',
  press_oh: 'front', lateral_raise: 'front', front_raise: 'front', curl: 'front', hammer_curl: 'front',
  fly: 'front', cable_fly: 'front', pushup: 'side', pullup: 'rear', pulldown: 'rear',
};
